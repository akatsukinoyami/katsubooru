import { afterEach, expect, test } from 'bun:test';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { eq } from 'drizzle-orm';
import { db, schema } from './db';
import { mediaPath } from './ingest';
import { translateMedia, translateNotes } from './translate';

const { source, media, post, note, tag, postTag } = schema;
const realFetch = globalThis.fetch;
afterEach(() => (globalThis.fetch = realFetch));

test('OCR text is translated into notes; translating again replaces only our notes', async () => {
	const [s] = db.insert(source).values({ kind: 'danbooru', name: 'tr', baseUrl: 'https://tr' }).returning().all();
	const sha256 = 'translate'.padEnd(64, '0');
	mkdirSync(dirname(mediaPath(sha256, 'png')), { recursive: true });
	await Bun.write(mediaPath(sha256, 'png'), 'png');
	const [m] = db.insert(media).values({ sha256, md5: 'tr', ext: 'png', width: 900, height: 1200, size: 3, rating: 'g' }).returning().all();
	const [p] = db.insert(post).values({ sourceId: s.id, sourcePostId: 1, md5: 'tr', mediaId: m.id, rating: 'g' }).returning().all();
	db.insert(note).values({ postId: p.id, x: 0, y: 0, width: 10, height: 10, body: 'site note' }).run();

	const asked: string[] = [];
	const ocr = Bun.serve({ port: 18790, fetch: (req) => (asked.push(new URL(req.url).search), Response.json({ boxes: [
		{ x: 600, y: 140, width: 170, height: 380, text: '今日は雨だね。' },
		{ x: 115, y: 346, width: 156, height: 306, text: 'ううん' }
	] })) });
	let sent = '';
	let answer = ['Дождь сегодня.', 'Не-а'];
	globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
		if (!String(url).startsWith('https://api.deepseek.com/')) return realFetch(url, init);
		sent = String(init?.body);
		return Response.json({ choices: [{ message: { content: JSON.stringify({ lines: answer }) } }] });
	}) as typeof fetch;
	try {
		// "" = DeepSeek says the box is OCR noise: no note for it.
		answer = ['Дождь сегодня.', ''];
		expect(await translateMedia(m, 'ru')).toBe(1);
		answer = ['Дождь сегодня.', 'Не-а'];
		expect(await translateMedia(m, 'ru')).toBe(2);
	} finally {
		ocr.stop(true);
	}
	expect(asked[0]).toBe('?w=900&h=1200');
	expect(JSON.parse(JSON.parse(sent).messages[1].content)).toEqual({ lines: ['今日は雨だね。', 'ううん'] });
	// Site notes: only their text goes out (HTML removed); our OCR notes are left alone.
	globalThis.fetch = (async (_: unknown, init?: RequestInit) => {
		sent = String(init?.body);
		return Response.json({ choices: [{ message: { content: JSON.stringify({ lines: ['заметка сайта'] }) } }] });
	}) as typeof fetch;
	db.update(note).set({ body: 'site<br>note' }).where(eq(note.ocr, false)).run();
	expect(await translateNotes(m.id, 'ru')).toBe(1);
	expect(JSON.parse(JSON.parse(sent).messages[1].content)).toEqual({ lines: ['site\nnote'] });
	// Context: characters, series and who is on the page go with the lines; other tags do not.
	const tags = db.insert(tag).values([['hatsune_miku', 'character'], ['vocaloid', 'copyright'], ['1girl', 'general'], ['rain', 'general']]
		.map(([name, type]) => ({ name: `${name}`, type: type as 'general' }))).returning().all();
	db.insert(postTag).values(tags.map((t) => ({ postId: p.id, tagId: t.id }))).run();
	await translateNotes(m.id, 'ru');
	expect(JSON.parse(JSON.parse(sent).messages[1].content)).toEqual({
		context: { characters: ['hatsune miku'], series: ['vocaloid'], people: ['1girl'] }, lines: ['site\nnote']
	});
	const notes = db.select({ body: note.body, ocr: note.ocr, translation: note.translation }).from(note).where(eq(note.postId, p.id)).all();
	expect(notes).toEqual([
		{ body: 'site<br>note', ocr: false, translation: 'заметка сайта' },
		{ body: '今日は雨だね。', ocr: true, translation: 'Дождь сегодня.' },
		{ body: 'ううん', ocr: true, translation: 'Не-а' }
	]);
});
