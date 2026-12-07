import { expect, test } from 'bun:test';
import { noteTint } from './noteTint';

/** 20×20 picture: white, with a pink disc of radius 10 (round bubble) or a pink square (box), and a dark text line. */
function pic(round: boolean) {
	const px = new Uint8ClampedArray(20 * 20 * 4);
	for (let y = 0; y < 20; y++)
		for (let x = 0; x < 20; x++) {
			const pink = !round || Math.hypot(x - 9.5, y - 9.5) < 10;
			const c = x === 10 ? [20, 20, 20] : pink ? [240, 180, 180] : [255, 255, 255];
			px.set([...c, 255], (y * 20 + x) * 4);
		}
	return px;
}
const box = { x: 0, y: 0, width: 20, height: 20 };

test('noteTint: round bubble = its fill colour as an ellipse', () => {
	expect(noteTint(pic(true), 20, box)).toEqual({ color: 'rgb(240 180 180)', dark: false, oval: true });
});

test('noteTint: square box keeps the rectangle', () => {
	expect(noteTint(pic(false), 20, box).oval).toBe(false);
});

test('noteTint: dark fill wants light text', () => {
	const px = new Uint8ClampedArray(4 * 4 * 4).fill(30);
	expect(noteTint(px, 4, { x: 0, y: 0, width: 4, height: 4 }).dark).toBe(true);
});

test('noteTint: a note inside the bubble, shown bigger, sticks out and gets the ellipse', () => {
	const inner = { x: 6, y: 6, width: 8, height: 8 };
	expect(noteTint(pic(true), 20, inner).oval).toBe(false);
	expect(noteTint(pic(true), 20, inner, { x: 0, y: 0, width: 20, height: 20 }).oval).toBe(true);
});

test('noteTint: a page of plain text (corners on text strokes) keeps the rectangle', () => {
	// White, every third column a dark stroke, like dense lines of text.
	const px = new Uint8ClampedArray(30 * 30 * 4);
	for (let i = 0; i < 30 * 30; i++) px.set(i % 30 % 3 === 1 ? [20, 20, 20, 255] : [255, 255, 255, 255], i * 4);
	expect(noteTint(px, 30, { x: 0, y: 0, width: 30, height: 30 }, { x: 0, y: 0, width: 30, height: 30 }).oval).toBe(false);
});

test('noteTint: white bubble with an outline on a white page (box = the bubble shrunk 8%) gets the ellipse', () => {
	const px = new Uint8ClampedArray(40 * 40 * 4);
	for (let y = 0; y < 40; y++)
		for (let x = 0; x < 40; x++) px.set(Math.abs(Math.hypot(x - 19.5, y - 19.5) - 18) < 1 ? [20, 20, 20, 255] : [255, 255, 255, 255], (y * 40 + x) * 4);
	expect(noteTint(px, 40, { x: 5, y: 5, width: 30, height: 30 }).oval).toBe(true);
});

test('noteTint: square bubble with a thick outline on a dark page, box just inside the outline, keeps the rectangle', () => {
	// Dark page, black outline 3 px, white inside from 6 to 33; the note box starts on the outline.
	const px = new Uint8ClampedArray(40 * 40 * 4);
	for (let y = 0; y < 40; y++)
		for (let x = 0; x < 40; x++) {
			const d = Math.min(x, y, 39 - x, 39 - y);
			px.set(d < 3 ? [60, 60, 80, 255] : d < 6 ? [0, 0, 0, 255] : [250, 250, 250, 255], (y * 40 + x) * 4);
		}
	expect(noteTint(px, 40, { x: 5, y: 5, width: 30, height: 30 }).oval).toBe(false);
	expect(noteTint(px, 40, { x: 5, y: 5, width: 30, height: 30 }, { x: 2, y: 5, width: 36, height: 30 }).oval).toBe(false);
});
