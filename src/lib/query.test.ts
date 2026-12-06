import { expect, test } from 'bun:test';
import { covers, parseBlacklist, parseQuery } from './query';
import { strictest } from './rating';

test('parseQuery: and, not, or, rating', () => {
	expect(parseQuery('Blue_Hair {cat_ears ~ neko ears} -sketch rating:safe source:Gelbooru -source:rule34 has:Notes -has:sitetags')).toEqual({
		groups: [['cat_ears', 'neko_ears'], ['blue_hair']],
		exclude: ['sketch'],
		rating: 'g',
		sources: ['gelbooru'],
		notSources: ['rule34'],
		has: ['notes'],
		notHas: ['sitetags']
	});
	expect(parseQuery('  ')).toEqual({ groups: [], exclude: [], sources: [], notSources: [], has: [], notHas: [] });
	expect(parseQuery('has:nothing').groups).toEqual([['has:nothing']]); // unknown: a plain tag
	expect([parseQuery('order:Random a').order, parseQuery('order:best').order]).toEqual(['random', undefined]);
	expect(parseQuery('rating:nonsense -').groups).toEqual([['-']]);
});

test('strictest rating wins', () => {
	expect(strictest('g', 'q', 's')).toBe('q');
	expect(strictest('g')).toBe('g');
});

test('parseBlacklist', () => {
	expect(parseBlacklist(' Gore  gore\tsketch ')).toEqual(['gore', 'sketch']);
	expect(parseBlacklist(undefined)).toEqual([]);
});

test('covers: same query, wider query, OR groups, filters', () => {
	const c = (wide: string, narrow: string) => covers(parseQuery(wide), parseQuery(narrow));
	expect(c('a b', 'b a') && c('b a', 'a b')).toBe(true); // same, any order
	expect(c('a', 'a b')).toBe(true);
	expect(c('a b', 'a')).toBe(false);
	expect(c('{a ~ b}', 'a')).toBe(true);
	expect(c('a', '{a ~ b}')).toBe(false);
	expect(c('{a ~ b ~ c}', 'x {a ~ b}')).toBe(true);
	expect(c('a -x', 'a')).toBe(false);
	expect(c('a', 'a -x rating:e source:gelbooru')).toBe(true);
	expect(c('a rating:e', 'a rating:s')).toBe(false);
	expect(c('a source:danbooru', 'a')).toBe(false);
});
