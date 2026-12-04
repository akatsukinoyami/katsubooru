import { expect, test } from 'bun:test';
import { mergeOrder, sameComic } from './sets';

test('mergeOrder keeps the first order and puts extra pages after their neighbour', () => {
	expect(mergeOrder([['a', 'b', 'c', 'd'], ['a', 'x', 'c', 'd', 'y']])).toEqual(['a', 'x', 'b', 'c', 'd', 'y']);
	expect(mergeOrder([['b', 'c'], ['z', 'b']])).toEqual(['z', 'b', 'c']);
	expect(mergeOrder([])).toEqual([]);
});

test('sameComic needs half of the smaller pool and 2+ shared pages', () => {
	expect(sameComic(1, 1, 30)).toBe(true); // one-page pool inside a big one
	expect(sameComic(1, 20, 30)).toBe(false); // one shared cover is not enough
	expect(sameComic(5, 10, 40)).toBe(true);
	expect(sameComic(4, 10, 40)).toBe(false);
});
