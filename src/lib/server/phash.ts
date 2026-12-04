// Perceptual hash (pHash): similar pictures get hashes with few different bits. See PLAN.md "Same picture".

const N = 32; // the picture is shrunk to 32×32 gray pixels
// cos((2x+1)·u·π / 2N) for the 8 lowest frequencies u.
const COS = Array.from({ length: 8 }, (_, u) => Array.from({ length: N }, (_, x) => Math.cos(((2 * x + 1) * u * Math.PI) / (2 * N))));

/** 64-bit pHash of 32×32 gray pixels, as 16 hex chars. */
export function phashOf(px: Uint8Array): string {
	const dct: number[] = [];
	for (let v = 0; v < 8; v++)
		for (let u = 0; u < 8; u++) {
			let s = 0;
			for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) s += px[y * N + x] * COS[u][x] * COS[v][y];
			dct.push(s);
		}
	// Bit = above the median. The first value (mean brightness) is left out of the median.
	const median = dct.slice(1).sort((a, b) => a - b)[31];
	let hi = 0, lo = 0;
	for (let i = 0; i < 64; i++) {
		if (dct[i] <= median) continue;
		if (i < 32) hi |= 1 << i;
		else lo |= 1 << (i - 32);
	}
	return (hi >>> 0).toString(16).padStart(8, '0') + (lo >>> 0).toString(16).padStart(8, '0');
}

const bits = (n: number) => {
	n -= (n >>> 1) & 0x55555555;
	n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
	return (((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};

/** Number of different bits between two hashes (0 = same picture, 64 = opposite). */
export const hamming = (a: string, b: string) =>
	bits(parseInt(a.slice(0, 8), 16) ^ parseInt(b.slice(0, 8), 16)) + bits(parseInt(a.slice(8), 16) ^ parseInt(b.slice(8), 16));

/** pHash of an image or a video frame. ffmpeg shrinks it to 32×32 gray. */
export async function phashFile(file: string): Promise<string> {
	// shortcut: one frame per video (the same frame logic as the thumbnail). Hash a few frames if videos get missed.
	const p = Bun.spawn(
		['ffmpeg', '-v', 'error', '-i', file, '-vf', `thumbnail,scale=${N}:${N},format=gray`, '-frames:v', '1', '-f', 'rawvideo', '-'],
		{ stdout: 'pipe', stderr: 'pipe' }
	);
	const px = new Uint8Array(await new Response(p.stdout).arrayBuffer());
	if ((await p.exited) !== 0 || px.length !== N * N) throw new Error(`ffmpeg phash failed: ${await new Response(p.stderr).text()}`);
	return phashOf(px);
}
