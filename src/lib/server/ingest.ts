import { and, eq, inArray, sql } from 'drizzle-orm';
import { mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { MEDIA_DIR, THUMB_DIR } from './config';
import { db, schema } from './db';
import { normTag } from '../query';
import { strictest } from '../rating';
import { aliasIds } from './aliases';
import { ADAPTERS } from './sources';
import { politeFetch } from './sources/http';
import type { SiteMeta, SitePost, SourceRow } from './sources/types';

const { media, post, tag, postTag, note } = schema;

export const mediaPath = (sha256: string, ext: string) =>
	join(MEDIA_DIR, sha256.slice(0, 2), sha256.slice(2, 4), `${sha256}.${ext}`);
export const thumbPath = (sha256: string) => join(THUMB_DIR, sha256.slice(0, 2), `${sha256}.jpg`);

async function makeThumb(src: string, out: string) {
	mkdirSync(dirname(out), { recursive: true });
	// ffmpeg reads every format we get (jpg/png/gif/webp/avif/mp4/webm); `thumbnail` picks a good video frame.
	const p = Bun.spawn(
		['ffmpeg', '-v', 'error', '-y', '-i', src, '-vf',
			'thumbnail,scale=300:300:force_original_aspect_ratio=decrease', '-frames:v', '1', out],
		{ stderr: 'pipe' }
	);
	if ((await p.exited) !== 0) throw new Error(`ffmpeg thumb failed: ${await new Response(p.stderr).text()}`);
}

/** Download the file, check md5, write it and its thumbnail to disk. */
export async function fetchAndStore(src: SourceRow, p: SitePost) {
	// shortcut: whole file in memory (videos can be ~100 MB). Stream to disk if memory becomes a problem.
	const a = ADAPTERS[src.kind];
	const res = await politeFetch(src.id, a.minIntervalMs, p.fileUrl, a.headers(src));
	const bytes = new Uint8Array(await res.arrayBuffer());
	const md5 = new Bun.CryptoHasher('md5').update(bytes).digest('hex');
	if (md5 !== p.md5) throw new Error(`md5 mismatch for post ${p.id}: got ${md5}, site says ${p.md5}`);
	const sha256 = new Bun.CryptoHasher('sha256').update(bytes).digest('hex');

	const file = mediaPath(sha256, p.ext);
	if (!existsSync(file)) {
		mkdirSync(dirname(file), { recursive: true });
		await Bun.write(file, bytes);
	}
	await makeThumb(file, thumbPath(sha256));
	return { sha256, md5, size: bytes.length };
}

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

function tagIds(src: SourceRow, tags: SitePost['tags']): number[] {
	if (!tags.length) return [];
	const all = [...new Set(tags.map((t) => normTag(t.name)))];
	const aliased = aliasIds(src.id, all);
	const names = all.filter((n) => !aliased.has(n));
	if (!names.length) return [...new Set(aliased.values())];
	const typeOf = new Map(tags.map((t) => [normTag(t.name), t.type]));
	db.insert(tag)
		.values(names.map((name) => ({ name, type: typeOf.get(name) ?? 'general' })))
		.onConflictDoNothing()
		.run();
	const ids = db.select({ id: tag.id }).from(tag).where(inArray(tag.name, names)).all().map((r) => r.id);
	return [...new Set([...ids, ...aliased.values()])];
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
	tx.delete(note).where(eq(note.postId, postId)).run();
	if (meta.notes.length) tx.insert(note).values(meta.notes.map((n) => ({ ...n, postId }))).run();
}

/** Save one site post. Same file from another site (same md5) is linked, not downloaded again. */
export async function ingest(src: SourceRow, p: SitePost): Promise<'new' | 'linked' | 'known'> {
	const known = db
		.select({ id: post.id })
		.from(post)
		.where(and(eq(post.sourceId, src.id), eq(post.sourcePostId, p.id)))
		.get();
	if (known) return 'known';

	const existing = db.select({ id: media.id, rating: media.rating }).from(media).where(eq(media.md5, p.md5)).get();
	const mediaId = existing?.id ?? (await downloadMedia(src, p));
	const ids = tagIds(src, p.tags);

	db.transaction((tx) => {
		const [row] = tx
			.insert(post)
			.values({
				sourceId: src.id,
				sourcePostId: p.id,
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
		if (existing && existing.rating !== strictest(existing.rating, p.rating)) {
			tx.update(media).set({ rating: strictest(existing.rating, p.rating) }).where(eq(media.id, mediaId)).run();
		}
	});
	return existing ? 'linked' : 'new';
}

/** Recount tag usage. One query, run after each worker pass. */
export function recountTags() {
	db.run(sql`
		UPDATE tag SET
			media_count = (SELECT count(DISTINCT p.media_id) FROM post_tag pt JOIN post p ON p.id = pt.post_id WHERE pt.tag_id = tag.id),
			safe_count = (SELECT count(DISTINCT p.media_id) FROM post_tag pt JOIN post p ON p.id = pt.post_id
				JOIN media m ON m.id = p.media_id WHERE pt.tag_id = tag.id AND m.rating = 'g')
	`);
}
