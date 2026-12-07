export type Tint = { color: string; dark: boolean; oval: boolean };

/**
 * Look of a translation note over its speech bubble. `px` = RGBA pixels of the picture, `w` = its width, box in the same pixels.
 * color: the most common colour in the box (the original text is thin strokes, the bubble fill is most of it).
 * oval: at two or more corners of `shown` (the box on screen, often bigger than the note) the bubble's edge
 * curves away (see `round`): an ellipse covers it better.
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
	const [mx, my] = [shown.x + shown.width / 2, shown.y + shown.height / 2];
	// How deep the bubble starts, from (x, y) inwards along (dx, dy): the first of 3 fill samples in a row,
	// 0–1 of 30% of the box (text further in does not count). Never: NaN, no answer (a dark column, the box is off the bubble).
	const line = (x: number, y: number, dx: number, dy: number, len: number) =>
		Array.from({ length: 16 }, (_, i) => far(at(x + (dx * len * i) / 15, y + (dy * len * i) / 15)));
	const depth = (x: number, y: number, dx: number, dy: number) => {
		const hits = line(x, y, dx, dy, 0.3 * (dx ? shown.width : shown.height));
		const i = hits.findIndex((h, i) => !h && !hits[i + 1] && !hits[i + 2] && i < 14);
		return i < 0 ? NaN : i / 16;
	};
	// Round corner: going in from the corner, the bubble starts much deeper than going in from the middle of the side.
	// A square bubble (any outline, any page) starts equally deep at both.
	// The corner never reaches the fill but the side does: deeper still.
	const deeper = (a: number, b: number) => (Number.isNaN(b) ? undefined : Number.isNaN(a) || a - b > 0.2);
	// A white bubble on a white page starts at once everywhere; but on the way to the centre, a bit in, its outline crosses.
	// Not at the very corner: that is the outline of a square bubble the box sits on.
	const ring = (cx: number, cy: number) => {
		const hits = line(cx, cy, mx - cx, my - cy, 0.3);
		const n = hits.filter(Boolean).length, first = hits.indexOf(true);
		return n >= 1 && n <= 3 && first >= 3 && hits.lastIndexOf(true) < 10;
	};
	const round = (cx: number, cy: number, dx: number, dy: number) => {
		const row = deeper(depth(cx, cy, dx, 0), depth(cx, my, dx, 0)), col = deeper(depth(cx, cy, 0, dy), depth(mx, cy, 0, dy));
		return ((row ?? col) === true && (col ?? row) === true) || ring(cx, cy);
	};
	const oval = [round(x0, y0, 1, 1), round(x1, y0, -1, 1), round(x0, y1, 1, -1), round(x1, y1, -1, -1)].filter(Boolean).length >= 2;
	return { color: `rgb(${fill.join(' ')})`, dark: 0.299 * fill[0] + 0.587 * fill[1] + 0.114 * fill[2] < 128, oval };
}
