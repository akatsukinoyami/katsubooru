import { expect, test } from 'bun:test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { parseQuery } from '../query';
import { db, schema } from './db';
import { mediaPath, recountTags } from './ingest';
import { searchMedia } from './search';
import { autoTags, saveAutoTags, tagMedia } from './tagger';

test('tagger answer: cuts by type, rating from the best rating tag', async () => {
	let got = 0;
	const server = Bun.serve({ port: 18790, fetch: async (req) => {
		got = (await req.arrayBuffer()).byteLength;
		return Response.json({ tags: [
			{ name: 'cat_ears', category: 0, score: 0.9 }, { name: 'weak', category: 0, score: 0.3 },
			{ name: 'some_girl', category: 4, score: 0.8 }, { name: 'sure_girl', category: 4, score: 0.95 },
			{ name: 'general', category: 9, score: 0.1 }, { name: 'explicit', category: 9, score: 0.7 }
		] });
	} });
	try {
		const m = { sha256: 'ab'.repeat(32), ext: 'jpg' };
		mkdirSync(dirname(mediaPath(m.sha256, m.ext)), { recursive: true });
		writeFileSync(mediaPath(m.sha256, m.ext), 'pic');
		const r = await autoTags(m);
		expect(got).toBe(3); // the file was sent
		expect(r.rating).toBe('e');
		expect(r.tags.map((t) => t.name)).toEqual(['cat_ears', 'sure_girl']);
	} finally {
		server.stop(true);
	}
});

test('worker step: model tags are saved with model and score, found by search, counted', async () => {
	const server = Bun.serve({ port: 18790, fetch: (req) => new URL(req.url).pathname === '/tag'
		? Response.json({ model: 'test-model', tags: [{ name: 'model_only_tag', category: 0, score: 0.8 }] })
		: Response.json({ model: 'test-model' }) });
	try {
		const sha256 = 'cd'.repeat(32);
		mkdirSync(dirname(mediaPath(sha256, 'jpg')), { recursive: true });
		writeFileSync(mediaPath(sha256, 'jpg'), 'pic');
		db.update(schema.media).set({ taggedWith: '' }).where(sql`1`).run(); // only this media is to do
		const [m] = db.insert(schema.media).values({ sha256, md5: 'cd'.repeat(16), ext: 'jpg', width: 1, height: 1, size: 3, rating: 'g' }).returning().all();
		await tagMedia();
		expect(db.select().from(schema.media).where(eq(schema.media.id, m.id)).get()!.taggedWith).toBe('test-model');
		const t = db.select().from(schema.tag).where(eq(schema.tag.name, 'model_only_tag')).get()!;
		expect(t.mediaCount).toBe(1);
		expect(db.select().from(schema.autoTag).where(eq(schema.autoTag.mediaId, m.id)).all())
			.toEqual([{ mediaId: m.id, tagId: t.id, model: 'test-model', score: 0.8 }]);
		expect(searchMedia(parseQuery('model_only_tag'), true, 1).map((r) => r.id)).toEqual([m.id]);
		const found = (q: string) => searchMedia(parseQuery(q), true, 1).map((r) => r.id).includes(m.id);
		expect([found('has:autotags -has:sitetags'), found('has:sitetags'), found('-has:autotags'), found('has:notes')]).toEqual([true, false, false, false]);
	} finally {
		server.stop(true);
	}
});

test('a retag that drops a tag recounts it', () => {
	const [m] = db.insert(schema.media).values({ sha256: 'ef'.repeat(32), md5: 'ef'.repeat(16), ext: 'jpg', width: 1, height: 1, size: 1, rating: 'g' }).returning().all();
	const count = () => db.select().from(schema.tag).where(eq(schema.tag.name, 'dropped_tag')).get()!.mediaCount;
	recountTags(sql`${m.id}`, saveAutoTags(m.id, 'm', [{ name: 'dropped_tag', type: 'general', score: 0.9 }]));
	expect(count()).toBe(1);
	recountTags(sql`${m.id}`, saveAutoTags(m.id, 'm', []));
	expect(count()).toBe(0);
});

test('video: 8 frames cut here, each tag scored by its 2nd best frame', async () => {
	let calls = 0;
	// Frame 1 alone sees a ghost; frames 1 and 2 see a hat.
	const server = Bun.serve({ port: 18790, fetch: () => { calls++; return Response.json({ model: 'm', tags: [
		{ name: 'girl', category: 0, score: 0.9 },
		...(calls <= 2 ? [{ name: 'hat', category: 0, score: calls === 1 ? 0.9 : 0.6 }] : []),
		...(calls === 1 ? [{ name: 'ghost', category: 0, score: 0.99 }] : [])
	] }); } });
	try {
		const sha256 = '12'.repeat(32);
		mkdirSync(dirname(mediaPath(sha256, 'mp4')), { recursive: true });
		await Bun.spawn(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=64x48:duration=2', mediaPath(sha256, 'mp4')]).exited;
		const r = await autoTags({ sha256, ext: 'mp4' });
		expect(calls).toBe(8);
		expect(r.tags.map((t) => [t.name, t.score])).toEqual([['girl', 0.9], ['hat', 0.6]]);
	} finally {
		server.stop(true);
	}
});
