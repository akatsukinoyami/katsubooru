export type Tint = { color: string; dark: boolean; oval: boolean };

/**
 * Look of a translation note over its speech bubble. `px` = RGBA pixels of the picture, `w` = its width, box in the same pixels.
 * color: the most common colour in the box (the original text is thin strokes, the bubble fill is most of it).
 * oval: two or more box corners are another colour, so the bubble is round and an ellipse covers it better.
 */
export function noteTint(px: Uint8ClampedArray, w: number, box: { x: number; y: number; width: number; height: number }): Tint {
	const at = (x: number, y: number) => {
		const i = (Math.floor(y) * w + Math.floor(x)) * 4;
		return [px[i], px[i + 1], px[i + 2]];
	};
	const buckets = new Map<number, number[]>();
	const step = Math.max(1, Math.min(box.width, box.height) / 20);
	for (let y = box.y; y < box.y + box.height; y += step)
		for (let x = box.x; x < box.x + box.width; x += step) {
			const [r, g, b] = at(x, y);
			const k = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
			const s = buckets.get(k) ?? [0, 0, 0, 0];
			s[0]++; s[1] += r; s[2] += g; s[3] += b;
			buckets.set(k, s);
		}
	const [n, r, g, b] = [...buckets.values()].reduce((a, c) => (c[0] > a[0] ? c : a));
	const fill = [r / n, g / n, b / n].map(Math.round);
	const far = ([cr, cg, cb]: number[]) => Math.hypot(cr - fill[0], cg - fill[1], cb - fill[2]) > 60;
	const [x0, y0, x1, y1] = [box.x + 1, box.y + 1, box.x + box.width - 2, box.y + box.height - 2];
	const oval = [at(x0, y0), at(x1, y0), at(x0, y1), at(x1, y1)].filter(far).length >= 2;
	return { color: `rgb(${fill.join(' ')})`, dark: 0.299 * fill[0] + 0.587 * fill[1] + 0.114 * fill[2] < 128, oval };
}
