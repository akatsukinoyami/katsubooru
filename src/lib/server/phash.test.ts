import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hamming, phashFile } from './phash';

// Real files made by ffmpeg: a picture, the same picture smaller as a low-quality jpg, and another picture.
const dir = mkdtempSync(join(tmpdir(), 'phash-'));
const make = async (name: string, args: string[]) => {
	const out = join(dir, name);
	await Bun.spawn(['ffmpeg', '-v', 'error', '-y', ...args, '-frames:v', '1', out]).exited;
	return out;
};

test('the same picture in another size and format is close, another picture is far', async () => {
	const a = await phashFile(await make('a.png', ['-f', 'lavfi', '-i', 'testsrc2=size=640x480']));
	const small = await phashFile(await make('b.jpg', ['-i', join(dir, 'a.png'), '-vf', 'scale=320:240', '-q:v', '20']));
	const other = await phashFile(await make('c.png', ['-f', 'lavfi', '-i', 'mandelbrot=size=640x480']));
	rmSync(dir, { recursive: true });
	expect(a).toMatch(/^[0-9a-f]{16}$/);
	expect(hamming(a, small)).toBeLessThanOrEqual(4);
	expect(hamming(a, other)).toBeGreaterThan(16);
});

test('hamming counts bits in both halves', () => {
	expect(hamming('0000000000000000', 'ffffffffffffffff')).toBe(64);
	expect(hamming('0000000100000000', '0000000000000003')).toBe(3);
});
