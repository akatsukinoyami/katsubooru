export type Tint = { color: string; dark: boolean; oval: boolean };

/**
 * Look of a translation note over its speech bubble. `px` = RGBA pixels of the picture, `w` = its width, box in the same pixels.
 * color: the most common colour in the box (the original text is thin strokes, the bubble fill is most of it).
 * oval: two or more corners of `shown` (the box on screen, often bigger than the note) are another colour:
 * it sticks out of a round bubble, and an ellipse covers it better.
 * A corner is a small patch, not one pixel: a corner on a text stroke (a page of plain text) is still the fill.
 */
type Box = { x: number; y: number; width: number; height: number };
export function noteTint(px: Uint8ClampedArray, w: number, box: Box, shown: Box = box): Tint {
	const h = px.length / 4 / w;
	const at = (x: number, y: number) => {
		const i = (Math.floor(Math.min(Math.max(y, 0), h - 1)) * w + Math.floor(Math.min(Math.max(x, 0), w - 1))) * 4;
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
	const [x0, y0, x1, y1] = [shown.x + 1, shown.y + 1, shown.x + shown.width - 2, shown.y + shown.height - 2];
	const d = Math.max(1, Math.min(shown.width, shown.height) / 40);
	const offs = [-2, -1, 0, 1, 2].map((o) => o * d);
	const away = (cx: number, cy: number) => offs.flatMap((ox) => offs.map((oy) => at(cx + ox, cy + oy))).filter(far).length > 12;
	const oval = [away(x0, y0), away(x1, y0), away(x0, y1), away(x1, y1)].filter(Boolean).length >= 2;
	return { color: `rgb(${fill.join(' ')})`, dark: 0.299 * fill[0] + 0.587 * fill[1] + 0.114 * fill[2] < 128, oval };
}
