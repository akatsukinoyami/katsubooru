// "Translate" button: the tagger reads the text on the picture locally (tagger/ocr.ts), DeepSeek translates
// only that text (the picture never leaves home), the result is saved as notes of the media's first post.
import { and, eq, inArray, sql } from 'drizzle-orm';
import { DEEPSEEK_API_KEY, DEEPSEEK_MODEL, TAGGER_URL } from './config';
import { db, schema } from './db';
import { mediaPath } from './ingest';
import type { Lang } from '../i18n';
import { noteText } from '../text';
import { setItems, setsOfMedia, STILL } from './sets';

const { note, post } = schema;
type Box = { x: number; y: number; width: number; height: number; text: string };
export const canTranslate = (ext: string) => !!TAGGER_URL && !!DEEPSEEK_API_KEY && STILL.has(ext);

/** Returns the number of notes saved. Old OCR notes of this media are replaced; site notes stay. */
export async function translateMedia(m: { id: number; sha256: string; ext: string; width: number; height: number }, lang: Lang) {
	const res = await fetch(`${TAGGER_URL}/ocr?w=${m.width}&h=${m.height}`, {
		method: 'POST', body: Bun.file(mediaPath(m.sha256, m.ext)), signal: AbortSignal.timeout(120_000)
	});
	const data = (await res.json()) as { boxes?: Box[]; error?: string };
	if (!res.ok || !data.boxes) throw new Error(`ocr: ${data.error ?? res.status}`);
	const done = data.boxes.length ? await deepseek(data.boxes.map((b) => b.text), lang, context(m.id)) : [];
	const posts = db.select({ id: post.id }).from(post).where(eq(post.mediaId, m.id)).orderBy(post.id).all().map((p) => p.id);
	if (!posts.length) throw new Error('media has no post');
	db.transaction((tx) => {
		tx.delete(note).where(and(inArray(note.postId, posts), eq(note.ocr, true))).run();
		// "" = DeepSeek found no real text in the box: no note.
		const keep = data.boxes!.flatMap(({ text, ...box }, i) => (done[i].trim() ? [{ ...box, postId: posts[0], ocr: true, body: text, translation: done[i], translationLang: lang }] : []));
		if (keep.length) tx.insert(note).values(keep).run();
	}, { behavior: 'immediate' });
	return done.filter((t) => t.trim()).length;
}

/** Site notes (e.g. Danbooru's English) into the viewer's language. Text only, no OCR. Returns the number translated. */
export async function translateNotes(mediaId: number, lang: Lang) {
	const notes = db.select({ id: note.id, body: note.body }).from(note).innerJoin(post, eq(post.id, note.postId))
		.where(and(eq(post.mediaId, mediaId), eq(note.ocr, false))).orderBy(note.id).all();
	if (!notes.length) return 0;
	const done = await deepseek(notes.map((n) => noteText(n.body)), lang, context(mediaId));
	db.transaction((tx) => notes.forEach((n, i) => tx.update(note).set({ translation: done[i], translationLang: lang }).where(eq(note.id, n.id)).run()), { behavior: 'immediate' });
	return notes.length;
}

// Tags that say who is on the page: the gender of the speakers decides the verb forms in Russian.
const WHO = /^(\d|6\+)(girl|boy)s?$|^multiple_(girls|boys)$|^(male|female|intersex|futanari|otoko_no_ko|yuri|yaoi|male_focus|female_focus)$/;

/** What the translator needs besides the lines: characters, series, who is on the page, the set and its previous page.
 * Only tag names and our earlier text go out, never the picture. */
export function context(mediaId: number) {
	const tags = db.all<{ name: string; type: string }>(sql`
		SELECT DISTINCT t.name, t.type FROM tag t WHERE t.id IN (
			SELECT pt.tag_id FROM post p JOIN post_tag pt ON pt.post_id = p.id WHERE p.media_id = ${mediaId}
			UNION SELECT tag_id FROM auto_tag WHERE media_id = ${mediaId})`);
	const names = (type: string) => tags.filter((t) => t.type === type).map((t) => t.name.replaceAll('_', ' '));
	const ctx: Record<string, unknown> = { characters: names('character'), series: names('copyright'), people: tags.filter((t) => t.type === 'general' && WHO.test(t.name)).map((t) => t.name) };
	const set = setsOfMedia(mediaId)[0];
	if (set) {
		ctx.comic = set.title;
		const ids = setItems(set.id, true, []).map((i) => i.mediaId);
		const prev = ids[ids.indexOf(mediaId) - 1];
		// Our earlier translation of the previous page: same names, same voices.
		if (prev) ctx.previousPage = db.select({ body: note.body, translation: note.translation }).from(note)
			.innerJoin(post, eq(post.id, note.postId)).where(eq(post.mediaId, prev)).orderBy(note.id).limit(30).all()
			.map((n) => (n.translation ? `${n.translation}\n${noteText(n.body)}` : noteText(n.body)));
	}
	return Object.fromEntries(Object.entries(ctx).filter(([, v]) => (Array.isArray(v) ? v.length : v)));
}

/** One request for the whole page: the lines give each other context (who speaks, what "it" is). */
async function deepseek(lines: string[], lang: Lang, context: Record<string, unknown>): Promise<string[]> {
	const res = await fetch('https://api.deepseek.com/chat/completions', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${DEEPSEEK_API_KEY}` },
		signal: AbortSignal.timeout(60_000),
		body: JSON.stringify({
			model: DEEPSEEK_MODEL,
			response_format: { type: 'json_object' },
			temperature: 1.3, // DeepSeek's advice for translation
			messages: [
				{ role: 'system', content: `You translate the text of one manga or illustration page (speech bubbles, notes) into ${LANGS_EN[lang]}. OCR text can have small errors. Keep the tone. "context" (if given) is for you only: use it for names, the gender of the speakers and the story so far; do not translate it. Answer as JSON: {"lines": [...]}, one translated string per input line, same order, same count. A line that is OCR noise (not real words, or one phrase repeated over and over) becomes \"\". A line is only its translation: never add notes, comments or explanations (e.g. about how you translated a name).` },
				{ role: 'user', content: JSON.stringify(Object.keys(context).length ? { context, lines } : { lines }) }
			]
		})
	});
	const data = (await res.json()) as { choices?: { message: { content: string } }[]; error?: { message: string } };
	if (!res.ok || !data.choices) throw new Error(`deepseek: ${data.error?.message ?? res.status}`);
	const out = (JSON.parse(data.choices[0].message.content) as { lines?: unknown }).lines;
	if (!Array.isArray(out) || out.length !== lines.length) throw new Error('deepseek: wrong number of lines');
	return out.map(String);
}

const LANGS_EN: Record<Lang, string> = { en: 'English', ru: 'Russian' };
