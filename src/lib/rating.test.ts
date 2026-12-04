import { expect, test } from 'bun:test';
import { ratingFilter, siteRatings } from './rating';

test('rating filter follows the query', () => {
	const g = ratingFilter('rating:general mdf_an');
	expect([g('g'), g('s'), g('q'), g('e')]).toEqual([true, false, false, false]);
	const noE = ratingFilter('cat -rating:e');
	expect([noE('g'), noE('e')]).toEqual([true, false]);
	expect(ratingFilter('cat')('e')).toBe(true);
	expect(ratingFilter('rating:g,s')('s')).toBe(true);
});

test('site spelling of ratings', () => {
	expect(siteRatings('rating:general mdf_an -rating:e', { g: 's' })).toBe('rating:s mdf_an -rating:e');
	expect(siteRatings('a rating:x', { g: 's' })).toBe('a rating:x');
});
