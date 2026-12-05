// Client of the tagger service (tagger/server.ts): Danbooru tags for a picture that came without tags.
import { and, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { existsSync } from 'node:fs';
import { TAGGER_URL } from './config';
import { db, schema } from './db';
import { mediaPath, recountTags, thumbPath } from './ingest';
import type { Rating } from './db/schema';

const { media, tag, autoTag } = schema;

// Character names need a surer guess: a wrong one is worse than none. Usual cuts for WD taggers.
const CUT = { general: 0.45, character: 0.85 }; // general: below ~0.4 is mostly wrong (checked by hand)
const RATING: Record<string, Rating> = { general: 'g', sensitive: 's', questionable: 'q', explicit: 'e' };

export type AutoTag = { name: string; type: 'general' | 'character'; score: number };

/** Tags and rating the model sees. Videos send their thumbnail: an mp4 piped to ffmpeg often has its index at the end. */
export async function autoTags(m: { sha256: string; ext: string }): Promise<{ model: string; rating: Rating; tags: AutoTag[] }> {
	const file = ['mp4', 'webm'].includes(m.ext) ? thumbPath(m.sha256) : mediaPath(m.sha256, m.ext);
	if (!existsSync(file)) throw new BadInput(`tagger: no file ${file}`);
	const res = await fetch(`${TAGGER_URL}/tag`, { method: 'POST', body: Bun.file(file), signal: AbortSignal.timeout(120_000) });
	const data = (await res.json()) as { model: string; tags?: { name: string; category: number; score: number }[]; error?: string };
	if (!res.ok || !data.tags) throw new (res.status === 400 ? BadInput : Error)(`tagger: ${data.error ?? res.status}`);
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

const BUDGET_MS = 10 * 60_000;

/**
 * Worker loop: model tags for media not tagged by the current model yet. Stops after BUDGET_MS, so tag counts
 * get updated now and then; the next run goes on from there. The tagger is down: try again next loop. Ratings stay from the sites.
 */
export async function tagMedia() {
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
	let retagged = false;
	try {
		while (Date.now() < end) {
			const batch = db.select({ id: media.id, sha256: media.sha256, ext: media.ext, taggedWith: media.taggedWith })
				.from(media).where(todo).orderBy(media.id).limit(100).all();
			if (!batch.length) break;
			for (const m of batch) {
				if (Date.now() > end) break;
				let tags: AutoTag[] = [];
				let by = '';
				try {
					({ model: by, tags } = await autoTags(m));
				} catch (e) {
					if (!(e instanceof BadInput)) throw e;
					console.error(`media ${m.id}:`, e.message);
				}
				saveAutoTags(m.id, by, tags);
				retagged ||= m.taggedWith !== null;
				done.push(m.id);
			}
		}
	} catch (e) {
		console.error('tagger:', e instanceof Error ? e.message : e);
	}
	if (!done.length) return;
	// A retag can drop old tags; only a full recount finds those.
	recountTags(retagged ? undefined : sql.join(done.map((id) => sql`${id}`), sql`, `));
	console.log(`tagger: tagged ${done.length} media`);
}

/** Replaces the model tags of one media. by = '' marks a file the model cannot read. */
export function saveAutoTags(mediaId: number, by: string, tags: AutoTag[]) {
	db.transaction((tx) => {
		tx.delete(autoTag).where(eq(autoTag.mediaId, mediaId)).run();
		if (tags.length) {
			tx.insert(tag).values(tags.map((t) => ({ name: t.name, type: t.type }))).onConflictDoNothing().run();
			const ids = new Map(tx.select({ id: tag.id, name: tag.name }).from(tag).where(inArray(tag.name, tags.map((t) => t.name))).all()
				.map((t) => [t.name, t.id]));
			tx.insert(autoTag).values(tags.map((t) => ({ mediaId, tagId: ids.get(t.name)!, model: by, score: t.score }))).run();
		}
		tx.update(media).set({ taggedWith: by }).where(eq(media.id, mediaId)).run();
	});
}
