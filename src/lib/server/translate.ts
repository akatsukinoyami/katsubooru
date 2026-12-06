// "Translate" button: the tagger reads the text on the picture locally (tagger/ocr.ts), DeepSeek translates
// only that text (the picture never leaves home), the result is saved as notes of the media's first post.
import { and, eq, inArray } from 'drizzle-orm';
import { DEEPSEEK_API_KEY, DEEPSEEK_MODEL, TAGGER_URL } from './config';
import { db, schema } from './db';
import { mediaPath } from './ingest';
import type { Lang } from '../i18n';
import { noteText } from '../text';
import { STILL } from './sets';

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
	const done = data.boxes.length ? await deepseek(data.boxes.map((b) => b.text), lang) : [];
	const posts = db.select({ id: post.id }).from(post).where(eq(post.mediaId, m.id)).orderBy(post.id).all().map((p) => p.id);
	if (!posts.length) throw new Error('media has no post');
	db.transaction((tx) => {
		tx.delete(note).where(and(inArray(note.postId, posts), eq(note.ocr, true))).run();
		if (done.length) tx.insert(note).values(data.boxes!.map(({ text, ...box }, i) => ({ ...box, postId: posts[0], ocr: true, body: `${done[i]}\n${text}` }))).run();
	}, { behavior: 'immediate' });
	return done.length;
}

/** Site notes (e.g. Danbooru's English) into the viewer's language. Text only, no OCR. Returns the number translated. */
export async function translateNotes(mediaId: number, lang: Lang) {
	const notes = db.select({ id: note.id, body: note.body }).from(note).innerJoin(post, eq(post.id, note.postId))
		.where(and(eq(post.mediaId, mediaId), eq(note.ocr, false))).orderBy(note.id).all();
	if (!notes.length) return 0;
	const done = await deepseek(notes.map((n) => noteText(n.body)), lang);
	db.transaction((tx) => notes.forEach((n, i) => tx.update(note).set({ translation: done[i] }).where(eq(note.id, n.id)).run()), { behavior: 'immediate' });
	return notes.length;
}

/** One request for the whole page: the lines give each other context (who speaks, what "it" is). */
async function deepseek(lines: string[], lang: Lang): Promise<string[]> {
	const res = await fetch('https://api.deepseek.com/chat/completions', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${DEEPSEEK_API_KEY}` },
		signal: AbortSignal.timeout(60_000),
		body: JSON.stringify({
			model: DEEPSEEK_MODEL,
			response_format: { type: 'json_object' },
			temperature: 1.3, // DeepSeek's advice for translation
			messages: [
				{ role: 'system', content: `You translate the text of one manga or illustration page (speech bubbles, notes) into ${LANGS_EN[lang]}. OCR text can have small errors. Keep the tone. Answer as JSON: {"lines": [...]}, one translated string per input line, same order, same count.` },
				{ role: 'user', content: JSON.stringify({ lines }) }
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
