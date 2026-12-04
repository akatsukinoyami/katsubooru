import { expect, test } from 'bun:test';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { eq } from 'drizzle-orm';
import { db, schema } from './db';
import { mediaPath } from './ingest';
import { hashMedia } from './sets';

const { source, media, post } = schema;

/** Write one test picture (mandelbrot: soft like a drawing) and add its media row and one post. */
async function add(name: string, ext: string, w: number, h: number, vf: string, srcId: number) {
	const sha256 = `merge${name}`.padEnd(64, '0');
	const file = mediaPath(sha256, ext);
	mkdirSync(dirname(file), { recursive: true });
	const p = Bun.spawn(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', `mandelbrot=size=640x480`, '-frames:v', '1', '-vf', `${vf}scale=${w}:${h}`, '-q:v', '8', file]);
	expect(await p.exited).toBe(0);
	const [m] = db.insert(media).values({ sha256, md5: name, ext, width: w, height: h, size: Bun.file(file).size, rating: 'g' }).returning().all();
	db.insert(post).values({ sourceId: srcId, sourcePostId: m.id, md5: name, mediaId: m.id, rating: 'g' }).run();
	return { ...m, file };
}

test('near-duplicates merge into the best file; an edited variant stays', async () => {
	const [s] = db.insert(source).values({ kind: 'gelbooru', name: 'merge', baseUrl: 'https://m' }).returning().all();
	const big = await add('big', 'png', 640, 480, '', s.id);
	const small = await add('small', 'jpg', 320, 240, '', s.id); // the same picture, smaller and recompressed
	const edited = await add('edit', 'jpg', 640, 480, 'drawbox=x=300:y=200:w=24:h=24:color=black:t=fill,', s.id);
	await hashMedia();

	const left = db.select({ id: media.id }).from(media).all().map((r) => r.id);
	expect(left).toContain(big.id);
	expect(left).toContain(edited.id);
	expect(left).not.toContain(small.id);
	expect(existsSync(small.file)).toBe(false);
	// The moved post keeps its own md5, so dedupe and sets still find the picture by it.
	expect(db.select().from(post).where(eq(post.md5, 'small')).get()!.mediaId).toBe(big.id);
});
