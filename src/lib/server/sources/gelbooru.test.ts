import { expect, test } from 'bun:test';
import { mapDapi, parseNotesXml } from './gelbooru';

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

test('parseNotesXml: active notes, attributes unescaped', () => {
	const xml = '<notes type="array"><note is_active="true" x="95" y="10" width="20" height="177" '
		+ 'body="&lt;div style=&quot;a&quot;&gt;Hi &amp;amp; bye&lt;br /&gt;x&lt;/div&gt;" id="1"/>'
		+ '<note is_active="false" x="1" y="1" width="1" height="1" body="old" id="2"/></notes>';
	expect(parseNotesXml(xml)).toEqual([{ x: 95, y: 10, width: 20, height: 177, body: '<div style="a">Hi &amp; bye<br />x</div>' }]);
	expect(parseNotesXml('<notes type="array"/>')).toEqual([]);
});
