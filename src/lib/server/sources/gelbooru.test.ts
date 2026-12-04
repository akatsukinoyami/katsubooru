import { expect, test } from 'bun:test';
import { mapDapi } from './gelbooru';

test('gelbooru post: md5, escaped tags, rating words, date', () => {
	const p = mapDapi(
		{ id: 5, md5: 'abc', file_url: 'https://img.gelbooru.com/x/abc.PNG', image: 'abc.PNG', width: 10, height: 20,
			rating: 'sensitive', score: 3, source: '', created_at: 'Fri Dec 04 12:34:56 -0600 2026', tags: 'cat_ears jack-o&#039;-lantern' },
		(n) => (n === 'cat_ears' ? 'general' : 'copyright')
	)!;
	expect(p).toMatchObject({ id: 5, md5: 'abc', ext: 'png', rating: 's', artistUrl: null });
	expect(p.postedAt?.toISOString()).toBe('2026-12-04T18:34:56.000Z');
	expect(p.tags).toEqual([{ name: 'cat_ears', type: 'general' }, { name: "jack-o'-lantern", type: 'copyright' }]);
});

test('rule34 post: hash field, old "safe" is not general, no file = skip', () => {
	const base = { id: 7, hash: 'def', width: 1, height: 1, score: null, tags: 'a' };
	expect(mapDapi({ ...base, file_url: 'https://x/def.jpg', rating: 'safe' }, () => 'general')).toMatchObject({ md5: 'def', rating: 's', postedAt: null });
	expect(mapDapi({ ...base, rating: 'explicit' }, () => 'general')).toBeNull();
});
