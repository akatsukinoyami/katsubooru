// Client of the tagger service (tagger/server.ts): Danbooru tags for a picture that came without tags.
import { TAGGER_URL } from './config';
import { mediaPath, thumbPath } from './ingest';
import type { Rating } from './db/schema';

// Character names need a surer guess: a wrong one is worse than none. Usual cuts for WD taggers.
const CUT = { general: 0.45, character: 0.85 }; // general: below ~0.4 is mostly wrong (checked by hand)
const RATING: Record<string, Rating> = { general: 'g', sensitive: 's', questionable: 'q', explicit: 'e' };

export type AutoTag = { name: string; type: 'general' | 'character'; score: number };

/** Tags and rating the model sees. Videos send their thumbnail: an mp4 piped to ffmpeg often has its index at the end. */
export async function autoTags(m: { sha256: string; ext: string }): Promise<{ rating: Rating; tags: AutoTag[] }> {
	const file = ['mp4', 'webm'].includes(m.ext) ? thumbPath(m.sha256) : mediaPath(m.sha256, m.ext);
	const res = await fetch(`${TAGGER_URL}/tag`, { method: 'POST', body: Bun.file(file), signal: AbortSignal.timeout(120_000) });
	const data = (await res.json()) as { tags?: { name: string; category: number; score: number }[]; error?: string };
	if (!res.ok || !data.tags) throw new Error(`tagger: ${data.error ?? res.status}`);
	const ratings = data.tags.filter((t) => t.category === 9).sort((a, b) => b.score - a.score);
	return {
		rating: RATING[ratings[0]?.name] ?? 'q',
		tags: data.tags.flatMap((t) => {
			const type = t.category === 4 ? 'character' : t.category === 0 ? 'general' : null;
			return type && t.score >= CUT[type] ? [{ name: t.name, type, score: t.score }] : [];
		})
	};
}
