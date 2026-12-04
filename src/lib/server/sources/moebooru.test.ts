import { expect, test } from 'bun:test';
import { mapMoebooru } from './moebooru';

const base = {
	id: 1200001, md5: '6318', file_url: 'https://files.yande.re/image/6318/yande.re%201200001%20garter.png', file_ext: 'png',
	file_size: 6683340, width: 2405, height: 3485, rating: 's' as const, score: 27, source: '', created_at: 1728975612,
	parent_id: null, tags: 'garter komeshiro_kasu yobi_gakka odd', last_noted_at: 0
};

test('moebooru post: safe = general, unix date, tag types incl. circle', () => {
	const p = mapMoebooru(base, { garter: 'general', komeshiro_kasu: 'artist', yobi_gakka: 'circle' })!;
	expect(p).toMatchObject({ id: 1200001, md5: '6318', ext: 'png', size: 6683340, rating: 'g', score: 27, artistUrl: null, parentId: null });
	expect(p.postedAt?.toISOString()).toBe('2024-10-15T07:00:12.000Z');
	expect(p.tags.map((t) => t.type)).toEqual(['general', 'artist', 'artist', 'general']);
});

test('moebooru post: deleted (no file) = skip', () => {
	expect(mapMoebooru({ ...base, file_url: undefined }, {})).toBeNull();
});
