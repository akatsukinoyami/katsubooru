import { expect, test } from 'bun:test';
import { bubbleOf } from './ocr';

test('text gets the smallest bubble around it, shrunk; each bubble once; no bubble stays undefined', () => {
	const big = { x: 0, y: 0, width: 1000, height: 1000 }, small = { x: 100, y: 100, width: 200, height: 300 };
	const taken = new Set<typeof big>();
	expect(bubbleOf({ x: 150, y: 150, width: 100, height: 200 }, [big, small], taken)).toEqual({ x: 116, y: 124, width: 168, height: 252 });
	expect(bubbleOf({ x: 150, y: 150, width: 100, height: 200 }, [small], taken)).toBeUndefined();
	expect(bubbleOf({ x: 2000, y: 0, width: 10, height: 10 }, [big], taken)).toBeUndefined();
});
