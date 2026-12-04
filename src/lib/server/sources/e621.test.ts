import { expect, test } from 'bun:test';
import { mapE621 } from './e621';

const base = {
	id: 101, created_at: '2007-02-13T19:19:33.103-05:00',
	files: { meta: { md5: 'dc5c', ext: 'jpg', size: 110370 }, original: { width: 800, height: 449, url: 'https://static1.e621.net/data/dc/5c/dc5c.jpg' } },
	stats: { score: { total: 108 } }, flags: { deleted: false }, has: { notes: true },
	relationships: { parent_id: 7 }, rating: 's' as const, description: '',
	sources: ['https://d.furaffinity.net/art/x/1.jpg', 'https://www.furaffinity.net/view/439884/'],
	tags: ['mouse', 'shonuff44']
};

test('e621 post: files, safe = general, artwork page over image link, tag types', () => {
	const p = mapE621(base, (n) => (n === 'shonuff44' ? 'artist' : 'general'))!;
	expect(p).toMatchObject({ id: 101, md5: 'dc5c', ext: 'jpg', size: 110370, width: 800, rating: 'g', score: 108, parentId: 7,
		artistUrl: 'https://www.furaffinity.net/view/439884/' });
	expect(p.postedAt?.toISOString()).toBe('2007-02-14T00:19:33.103Z');
	expect(p.tags).toEqual([{ name: 'mouse', type: 'general' }, { name: 'shonuff44', type: 'artist' }]);
});

test('e621 post: hidden, deleted or flash = skip', () => {
	const t = () => 'general';
	expect(mapE621({ ...base, files: { ...base.files, original: { ...base.files.original, url: null } } }, t)).toBeNull();
	expect(mapE621({ ...base, flags: { deleted: true } }, t)).toBeNull();
	expect(mapE621({ ...base, files: { ...base.files, meta: { ...base.files.meta, ext: 'swf' } } }, t)).toBeNull();
});
