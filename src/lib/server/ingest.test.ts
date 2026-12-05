import { expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { db, schema } from './db';
import { ingest } from './ingest';
import type { SitePost } from './sources/types';

const { source, media, post } = schema;

test('same file from two sites at the same time: one download, both posts linked, strictest rating', async () => {
	const p = Bun.spawn(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=64x48', '-frames:v', '1', '-f', 'mjpeg', '-']);
	const bytes = new Uint8Array(await new Response(p.stdout).arrayBuffer());
	let hits = 0;
	const server = Bun.serve({ port: 0, fetch: async () => { hits++; await Bun.sleep(50); return new Response(bytes); } });
	try {
		const md5 = new Bun.CryptoHasher('md5').update(bytes).digest('hex');
		const sites = db.insert(source).values([
			{ kind: 'gelbooru', name: 'ing1', baseUrl: 'https://i1' }, { kind: 'gelbooru', name: 'ing2', baseUrl: 'https://i2' }
		]).returning().all();
		const sitePost = (rating: 'g' | 'e'): SitePost => ({
			id: 1, md5, fileUrl: `http://localhost:${server.port}/f.jpg`, ext: 'jpg', width: 64, height: 48, size: bytes.length,
			rating, score: null, artistUrl: null, postedAt: null, parentId: null, tags: []
		});
		const res = await Promise.all([ingest(sites[0], sitePost('g')), ingest(sites[1], sitePost('e'))]);
		expect(res.sort()).toEqual(['linked', 'new']);
		expect(hits).toBe(1);
		const rows = db.select({ mediaId: post.mediaId }).from(post).where(eq(post.md5, md5)).all();
		expect(rows.length).toBe(2);
		expect(rows[0].mediaId).toBe(rows[1].mediaId);
		expect(db.select().from(media).where(eq(media.id, rows[0].mediaId)).get()!.rating).toBe('e');
	} finally {
		server.stop(true);
	}
});

test('a page instead of the file is skipped, not an error', async () => {
	const server = Bun.serve({ port: 0, fetch: () => new Response('not the file') });
	try {
		const [site] = db.insert(source).values({ kind: 'gelbooru', name: 'ing3', baseUrl: 'https://i3' }).returning().all();
		const res = await ingest(site, {
			id: 7, md5: '0'.repeat(32), fileUrl: `http://localhost:${server.port}/f.jpg`, ext: 'jpg', width: 1, height: 1, size: 1,
			rating: 'g', score: null, artistUrl: null, postedAt: null, parentId: null, tags: []
		});
		expect(res).toBe('skipped');
		expect(db.select().from(post).where(eq(post.sourceId, site.id)).all()).toEqual([]);
	} finally {
		server.stop(true);
	}
});

test('a file the site converted (other md5) is kept; the post keeps the site md5', async () => {
	const p = Bun.spawn(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=32x32', '-frames:v', '1', '-f', 'mjpeg', '-']);
	const bytes = new Uint8Array(await new Response(p.stdout).arrayBuffer());
	const server = Bun.serve({ port: 0, fetch: () => new Response(bytes, { headers: { 'content-type': 'image/jpeg' } }) });
	try {
		const [site] = db.insert(source).values({ kind: 'gelbooru', name: 'ing4', baseUrl: 'https://i4' }).returning().all();
		const res = await ingest(site, {
			id: 8, md5: '1'.repeat(32), fileUrl: `http://localhost:${server.port}/f.jpg`, ext: 'jpg', width: 32, height: 32, size: 1,
			rating: 'g', score: null, artistUrl: null, postedAt: null, parentId: null, tags: []
		});
		expect(res).toBe('new');
		expect(db.select({ md5: post.md5 }).from(post).where(eq(post.sourceId, site.id)).get()!.md5).toBe('1'.repeat(32));
	} finally {
		server.stop(true);
	}
});
