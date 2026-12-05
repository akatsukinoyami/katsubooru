import { expect, test } from 'bun:test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { mediaPath } from './ingest';
import { autoTags } from './tagger';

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
