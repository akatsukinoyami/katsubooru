// Client of the tagger service (tagger/server.ts): Danbooru tags for a picture that came without tags.
import { and, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { existsSync } from 'node:fs';
import { FFMPEG_TIMEOUT_MS, TAGGER_URL } from './config';
import { db, schema } from './db';
import { mediaPath, recountTags } from './ingest';
import type { Rating } from './db/schema';

const { media, tag, autoTag } = schema;

// Character names need a surer guess: a wrong one is worse than none. Usual cuts for WD taggers.
const CUT = { general: 0.45, character: 0.85 }; // general: below ~0.4 is mostly wrong (checked by hand)
const RATING: Record<string, Rating> = { general: 'g', sensitive: 's', questionable: 'q', explicit: 'e' };

export type AutoTag = { name: string; type: 'general' | 'character'; score: number };

// Frames the tagger looks at in a video or GIF: about 5 s of model time on the Ryzen.
const FRAMES = 8;
type Scored = { name: string; category: number; score: number };

/** Tags and rating the model sees. */
export async function autoTags(m: { sha256: string; ext: string }): Promise<{ model: string; rating: Rating; tags: AutoTag[] }> {
	const file = mediaPath(m.sha256, m.ext);
	if (!existsSync(file)) throw new BadInput(`tagger: no file ${file}`);
	if (!['mp4', 'webm', 'gif'].includes(m.ext)) return pick(await ask(Bun.file(file)));
	// Frames are cut here: a few small PNGs go over the network, not the whole video.
	const answers = [];
	for (const png of await frames(file)) answers.push(await ask(png));
	return pick({ model: answers[0].model, tags: secondBest(answers.map((a) => a.tags)) });
}

async function ask(body: Blob) {
	const res = await fetch(`${TAGGER_URL}/tag`, { method: 'POST', body, signal: AbortSignal.timeout(120_000) });
	const data = (await res.json()) as { model: string; tags?: Scored[]; error?: string };
	if (!res.ok || !data.tags) throw new (res.status === 400 ? BadInput : Error)(`tagger: ${data.error ?? res.status}`);
	return { model: data.model, tags: data.tags };
}

/** FRAMES frames spread over the video, as PNGs of model size. No length (a still GIF) = the first frame. */
async function frames(file: string) {
	const probe = Bun.spawn(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { stdout: 'pipe', timeout: FFMPEG_TIMEOUT_MS });
	const len = Number(await new Response(probe.stdout).text()) || 0;
	const out: Blob[] = [];
	for (const at of len ? Array.from({ length: FRAMES }, (_, i) => (len * (i + 0.5)) / FRAMES) : [0]) {
		// One at a time: the NAS CPU is weak. No key frame after that time (short video): decode up to it instead.
		const png = (await frameAt(file, at, true)) ?? (await frameAt(file, at, false));
		// The duration can be longer than the last frame: skip a time with no frame.
		if (png) out.push(png);
	}
	// A video needs 2 frames: secondBest() then keeps only tags two frames agree on.
	if (out.length < (len ? 2 : 1)) throw new BadInput(`ffmpeg: ${out.length} frames`);
	return out;
}

/** -ss before -i: a fast seek. keyOnly: decode only a key frame, not all frames up to the exact time. */
async function frameAt(file: string, at: number, keyOnly: boolean) {
	const p = Bun.spawn(['ffmpeg', '-v', 'error', ...(keyOnly ? ['-skip_frame', 'nokey'] : []), '-ss', String(at), '-i', file, '-frames:v', '1',
		'-vf', 'scale=448:448:force_original_aspect_ratio=decrease', '-f', 'image2pipe', '-c:v', 'png', '-'], { stdout: 'pipe', stderr: 'pipe', timeout: FFMPEG_TIMEOUT_MS });
	const png = new Uint8Array(await new Response(p.stdout).arrayBuffer());
	if ((await p.exited) !== 0) throw new BadInput(`ffmpeg: ${await new Response(p.stderr).text()}`);
	return png.length ? new Blob([png]) : undefined;
}

/**
 * A tag's score is its 2nd best frame: two frames must agree, so one odd frame adds no junk,
 * but a scene seen in 2+ frames counts. A tag missing in a frame scored below the server's floor there: 0.
 */
export function secondBest(frames: Scored[][]): Scored[] {
	const all = new Map<string, { t: Scored; scores: number[] }>();
	for (const f of frames) for (const t of f) (all.get(t.name) ?? all.set(t.name, { t, scores: [] }).get(t.name)!).scores.push(t.score);
	const nth = frames.length > 1 ? 1 : 0;
	return [...all.values()].map(({ t, scores }) => ({ ...t, score: scores.sort((a, b) => b - a)[nth] ?? 0 }));
}

function pick(data: { model: string; tags: Scored[] }): { model: string; rating: Rating; tags: AutoTag[] } {
	const ratings = data.tags.filter((t) => t.category === 9).sort((a, b) => b.score - a.score);
	return {
		model: data.model,
		rating: RATING[ratings[0]?.name] ?? 'q',
		tags: data.tags.flatMap((t) => {
			const type = t.category === 4 ? 'character' : t.category === 0 ? 'general' : null;
			return type && t.score >= CUT[type] ? [{ name: t.name, type, score: t.score }] : [];
		})
	};
}

/** The file is missing or the model cannot read it. Asking again gives the same answer. */
class BadInput extends Error {}

/** Tags one media again now (media page button). */
export async function retagMedia(m: { id: number; sha256: string; ext: string }) {
	const { model, tags } = await autoTags(m);
	recountTags(sql`${m.id}`, saveAutoTags(m.id, model, tags));
}

const BUDGET_MS = 10 * 60_000;

/**
 * Worker loop: model tags for media not tagged by the current model yet. Stops after BUDGET_MS, so tag counts
 * get updated now and then; the next run goes on from there. The tagger is down: try again next loop. Ratings stay from the sites.
 */
export async function tagMedia(onStep?: (what: string) => void) {
	if (!TAGGER_URL) return;
	let model: string;
	try {
		model = ((await (await fetch(TAGGER_URL, { signal: AbortSignal.timeout(10_000) })).json()) as { model: string }).model;
	} catch (e) {
		return console.error('tagger not reachable:', e instanceof Error ? e.message : e);
	}
	const todo = or(isNull(media.taggedWith), and(ne(media.taggedWith, model), ne(media.taggedWith, '')));
	const end = Date.now() + BUDGET_MS;
	const done: number[] = [];
	const lost: number[] = [];
	try {
		while (Date.now() < end) {
			const batch = db.select({ id: media.id, sha256: media.sha256, ext: media.ext, taggedWith: media.taggedWith })
				.from(media).where(todo).orderBy(media.id).limit(100).all();
			if (!batch.length) break;
			for (const m of batch) {
				if (Date.now() > end) break;
				let tags: AutoTag[] = [];
				let by = '';
				onStep?.(`media ${m.id}`);
				try {
					({ model: by, tags } = await autoTags(m));
				} catch (e) {
					if (!(e instanceof BadInput)) throw e;
					console.error(`media ${m.id}:`, e.message);
				}
				lost.push(...saveAutoTags(m.id, by, tags));
				done.push(m.id);
			}
		}
	} catch (e) {
		console.error('tagger:', e instanceof Error ? e.message : e);
	}
	if (!done.length) return;
	// Sync SQL: the worker does nothing else until it ends. Long for tags like 1girl.
	onStep?.(`tag counts of ${done.length} media`);
	recountTags(sql.join(done.map((id) => sql`${id}`), sql`, `), lost);
	console.log(`tagger: tagged ${done.length} media`);
}

/** Replaces the model tags of one media. by = '' marks a file the model cannot read. Returns the old tag ids, to recount. */
export function saveAutoTags(mediaId: number, by: string, tags: AutoTag[]) {
	return db.transaction((tx) => {
		const old = tx.select({ id: autoTag.tagId }).from(autoTag).where(eq(autoTag.mediaId, mediaId)).all().map((r) => r.id);
		tx.delete(autoTag).where(eq(autoTag.mediaId, mediaId)).run();
		if (tags.length) {
			tx.insert(tag).values(tags.map((t) => ({ name: t.name, type: t.type }))).onConflictDoNothing().run();
			const ids = new Map(tx.select({ id: tag.id, name: tag.name }).from(tag).where(inArray(tag.name, tags.map((t) => t.name))).all()
				.map((t) => [t.name, t.id]));
			tx.insert(autoTag).values(tags.map((t) => ({ mediaId, tagId: ids.get(t.name)!, model: by, score: t.score }))).run();
		}
		tx.update(media).set({ taggedWith: by }).where(eq(media.id, mediaId)).run();
		return old;
	}, { behavior: 'immediate' });
}
