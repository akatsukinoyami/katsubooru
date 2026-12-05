import { expect, test } from 'bun:test';
import { mapDanbooru } from './danbooru';

const base = {
	id: 1, md5: 'a', file_url: 'https://cdn/x.jpg', file_ext: 'jpg', image_width: 10, image_height: 10, file_size: 1,
	rating: 'g' as const, score: 0, source: 'https://i.pximg.net/img-original/img/1_p2.jpg', created_at: '',
	tag_string_general: '', tag_string_artist: '', tag_string_character: '', tag_string_copyright: '', tag_string_meta: ''
};

test('mapDanbooru: pixiv page link, commentary, active notes only', () => {
	const p = mapDanbooru({
		...base, pixiv_id: 5,
		artist_commentary: { original_title: 'T', original_description: 'D', translated_title: '', translated_description: '' },
		notes: [
			{ x: 1, y: 2, width: 3, height: 4, body: 'hi', is_active: true },
			{ x: 0, y: 0, width: 1, height: 1, body: 'old', is_active: false }
		]
	})!;
	expect(p.artistUrl).toBe('https://www.pixiv.net/artworks/5');
	expect(p.meta).toEqual({
		commentary: { title: 'T', body: 'D', titleEn: '', bodyEn: '' },
		notes: [{ x: 1, y: 2, width: 3, height: 4, body: 'hi' }]
	});
	expect(mapDanbooru(base)!.artistUrl).toBe(base.source);
});

test('mapDanbooru: ugoira zip is taken as its webm', () => {
	const p = mapDanbooru({ ...base, file_url: 'https://cdn/o.zip', file_ext: 'zip', large_file_url: 'https://cdn/s.webm' })!;
	expect([p.fileUrl, p.ext]).toEqual(['https://cdn/s.webm', 'webm']);
});
