import { and, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { FFMPEG_TIMEOUT_MS, MEDIA_DIR, THUMB_DIR } from './config';
import { db, schema } from './db';
import { normTag } from '../query';
import { strictest } from '../rating';
import { ADAPTERS } from './sources';
import { politeFetch } from './sources/http';
import type { SiteMeta, SitePost, SourceRow } from './sources/types';

const { media, post, tag, postTag, note } = schema;

export const mediaPath = (sha256: string, ext: string) =>
	join(MEDIA_DIR, sha256.slice(0, 2), sha256.slice(2, 4), `${sha256}.${ext}`);
export const thumbPath = (sha256: string) => join(THUMB_DIR, sha256.slice(0, 2), `${sha256}.jpg`);

/** This one file is bad (not a file, ffmpeg cannot read it). Skip the post, the rest goes on. */
export class BadFile extends Error {}

async function makeThumb(src: string, out: string) {
	mkdirSync(dirname(out), { recursive: true });
	// ffmpeg reads every format we get (jpg/png/gif/webp/avif/mp4/webm); `thumbnail` picks a good video frame.
	const p = Bun.spawn(
		['ffmpeg', '-v', 'error', '-y', '-i', src, '-vf',
			'thumbnail,scale=300:300:force_original_aspect_ratio=decrease', '-frames:v', '1', out],
		{ stderr: 'pipe', timeout: FFMPEG_TIMEOUT_MS }
	);
	if ((await p.exited) !== 0) throw new BadFile(`ffmpeg thumb failed: ${await new Response(p.stderr).text()}`);
}

/** Download the file, check md5, write it and its thumbnail to disk. */
export async function fetchAndStore(src: SourceRow, p: SitePost) {
	// shortcut: whole file in memory (videos can be ~100 MB). Stream to disk if memory becomes a problem.
	const a = ADAPTERS[src.kind];
	const res = await politeFetch(src.id, a.minIntervalMs, p.fileUrl, a.headers(src));
	// A page instead of the file (e.g. hotlink protection, error page).
	if (res.headers.get('content-type')?.startsWith('text/')) throw new BadFile(`post ${p.id}: the site sent a page, not the file`);
	const bytes = new Uint8Array(await res.arrayBuffer());
	const md5 = new Bun.CryptoHasher('md5').update(bytes).digest('hex');
	// Gelbooru converts some videos and keeps the md5 of the upload. post.md5 keeps the site's md5, so dedupe still works.
	if (md5 !== p.md5) console.log(`post ${p.id}: file md5 ${md5} differs from the site's ${p.md5} (converted by the site), kept`);
	const sha256 = new Bun.CryptoHasher('sha256').update(bytes).digest('hex');

	const file = mediaPath(sha256, p.ext);
	if (!existsSync(file)) {
		mkdirSync(dirname(file), { recursive: true });
		await Bun.write(file, bytes);
	}
	await makeThumb(file, thumbPath(sha256));
	return { sha256, md5, size: bytes.length };
}

/** md5 → media id of a download in progress. */
const downloading = new Map<string, Promise<number>>();

/** Download and store a new file. Returns the media id. */
async function downloadMedia(src: SourceRow, p: SitePost): Promise<number> {
	const { sha256, md5, size } = await fetchAndStore(src, p);
	const [row] = db
		.insert(media)
		.values({ sha256, md5, ext: p.ext, width: p.width, height: p.height, size, rating: p.rating })
		.onConflictDoUpdate({ target: media.sha256, set: { md5 } })
		.returning({ id: media.id })
		.all();
	return row.id;
}

function tagIds(tags: SitePost['tags']): number[] {
	if (!tags.length) return [];
	const names = [...new Set(tags.map((t) => normTag(t.name)))];
	const typeOf = new Map(tags.map((t) => [normTag(t.name), t.type]));
	db.insert(tag)
		.values(names.map((name) => ({ name, type: typeOf.get(name) ?? 'general' })))
		.onConflictDoNothing()
		.run();
	return db.select({ id: tag.id }).from(tag).where(inArray(tag.name, names)).all().map((r) => r.id);
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Replace commentary and notes of one post. Does nothing when the site gives no meta. */
export function saveMeta(tx: Tx, postId: number, meta: SiteMeta | undefined) {
	if (!meta) return;
	const c = meta.commentary;
	tx.update(post)
		.set({
			commentTitle: c?.title || null, commentBody: c?.body || null,
			commentTitleEn: c?.titleEn || null, commentBodyEn: c?.bodyEn || null,
			metaAt: new Date()
		})
		.where(eq(post.id, postId))
		.run();
	tx.delete(note).where(and(eq(note.postId, postId), eq(note.ocr, false))).run(); // our OCR notes stay
	if (meta.notes.length) tx.insert(note).values(meta.notes.map((n) => ({ ...n, postId }))).run();
}

/** Save one site post. Same file from another site (same md5) is linked, not downloaded again. */
export async function ingest(src: SourceRow, p: SitePost): Promise<'new' | 'linked' | 'known' | 'skipped'> {
	try {
		return await save(src, p);
	} catch (e) {
		// One bad file must not stop the subscription: it would stop at this post again on every check.
		if (!(e instanceof BadFile)) throw e;
		console.error(`${new URL(src.baseUrl).host}: post ${p.id} skipped:`, e.message);
		return 'skipped';
	}
}

async function save(src: SourceRow, p: SitePost): Promise<'new' | 'linked' | 'known'> {
	const known = db
		.select({ id: post.id })
		.from(post)
		.where(and(eq(post.sourceId, src.id), eq(post.sourcePostId, p.id)))
		.get();
	if (known) return 'known';

	// post.md5, not media.md5: after a near-duplicate merge the kept file has another md5.
	const existing = db.select({ id: media.id, rating: media.rating }).from(post).innerJoin(media, eq(media.id, post.mediaId))
		.where(eq(post.md5, p.md5)).get();
	// Sites run at the same time: the same file from a second site waits for the first download.
	const shared = existing ? undefined : downloading.get(p.md5);
	let mediaId = existing?.id;
	if (!mediaId) {
		const job = shared ?? downloadMedia(src, p).finally(() => downloading.delete(p.md5));
		if (!shared) downloading.set(p.md5, job);
		mediaId = await job;
	}
	const ids = tagIds(p.tags);

	db.transaction((tx) => {
		const [row] = tx
			.insert(post)
			.values({
				sourceId: src.id,
				sourcePostId: p.id,
				md5: p.md5,
				mediaId,
				rating: p.rating,
				score: p.score,
				artistUrl: p.artistUrl,
				postedAt: p.postedAt,
				parentId: p.parentId
			})
			.returning({ id: post.id })
			.all();
		if (ids.length) tx.insert(postTag).values(ids.map((tagId) => ({ postId: row.id, tagId }))).run();
		const was = existing?.rating ?? (shared && tx.select({ rating: media.rating }).from(media).where(eq(media.id, mediaId)).get()?.rating);
		if (was && was !== strictest(was, p.rating)) tx.update(media).set({ rating: strictest(was, p.rating) }).where(eq(media.id, mediaId)).run();
	}, { behavior: 'immediate' });
	return existing || shared ? 'linked' : 'new';
}

/** Recount tag usage. One query, run after each worker pass. */
/** SQL: media of posts added after this post id. */
export const mediaSince = (postId: number) => sql`SELECT media_id FROM post WHERE id > ${postId}`;
export const lastPostId = () => db.all<{ n: number | null }>(sql`SELECT max(id) AS n FROM post`)[0].n ?? 0;

// Media with tag.id, from the sites (post_tag) or a model (auto_tag).
const tagMedia = sql`SELECT p.media_id FROM post_tag pt JOIN post p ON p.id = pt.post_id WHERE pt.tag_id = tag.id
	UNION SELECT media_id FROM auto_tag WHERE tag_id = tag.id`;

/**
 * Recount tags of the given media (an SQL list or subquery of media ids) plus tagIds (e.g. tags a media just lost),
 * or of all media. A full recount takes seconds at 100k+ media.
 */
export function recountTags(mediaIds?: SQL, tagIds: number[] = []) {
	countTags(mediaIds ? sql`WHERE id IN (${touched(mediaIds, tagIds)})` : sql``);
}

/**
 * Same as recountTags(mediaIds, tagIds), a few tags at a time. Between the parts the worker does its other work,
 * and the web can write: one big UPDATE holds both for minutes in a big DB (tags like 1girl).
 */
export async function recountTagsInParts(mediaIds: SQL, tagIds: number[] = []) {
	const ids = db.all<{ id: number }>(touched(mediaIds, tagIds)).map((r) => r.id);
	for (let i = 0; i < ids.length; i += 20) {
		countTags(sql`WHERE id IN (SELECT value FROM json_each(${JSON.stringify(ids.slice(i, i + 20))}))`);
		await Bun.sleep(0);
	}
}

const countTags = (where: SQL) => db.run(sql`
	UPDATE tag SET (media_count, safe_count) =
		(SELECT count(*), coalesce(sum(m.rating = 'g'), 0) FROM media m WHERE m.id IN (${tagMedia}))
	${where}`);

// Tags of these media, plus tagIds.
const touched = (mediaIds: SQL, tagIds: number[]) => sql`SELECT pt.tag_id AS id FROM post_tag pt JOIN post p ON p.id = pt.post_id
	WHERE p.media_id IN (${mediaIds})
	UNION SELECT tag_id FROM auto_tag WHERE media_id IN (${mediaIds})
	UNION SELECT value FROM json_each(${JSON.stringify(tagIds)})`;
