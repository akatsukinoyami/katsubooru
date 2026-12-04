import { expect, test } from 'bun:test';
import { parseBlacklist, parseQuery } from './query';
import { strictest } from './rating';

test('parseQuery: and, not, or, rating', () => {
	expect(parseQuery('Blue_Hair {cat_ears ~ neko ears} -sketch rating:safe source:Gelbooru -source:rule34')).toEqual({
		groups: [['cat_ears', 'neko_ears'], ['blue_hair']],
		exclude: ['sketch'],
		rating: 'g',
		sources: ['gelbooru'],
		notSources: ['rule34']
	});
	expect(parseQuery('  ')).toEqual({ groups: [], exclude: [], sources: [], notSources: [] });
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
