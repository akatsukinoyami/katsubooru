import { expect, test } from 'bun:test';
import { inArray } from 'drizzle-orm';
import { db, schema } from './db';
import { addAlias, aliasSuggestions, rejectSuggestion, saveAliasPairs, siteTags, withAliases } from './aliases';

const { source, tag, media, post, postTag } = schema;

test('aliases group names; tags stay; each site gets the name it uses', () => {
	const [gel] = db.insert(source).values({ kind: 'gelbooru', name: 'g', baseUrl: 'https://x' }).returning().all();
	const [dan] = db.insert(source).values({ kind: 'danbooru', name: 'd', baseUrl: 'https://y' }).returning().all();
	const [a, b] = db.insert(tag).values([{ name: 'cat_ears' }, { name: 'nekomimi' }]).returning().all();
	const [m] = db.insert(media).values({ sha256: 'zz', md5: 'zz', ext: 'jpg', width: 1, height: 1, size: 1, rating: 'g' }).returning().all();
	const [p1, p2] = db.insert(post).values([
		{ sourceId: gel.id, sourcePostId: 1, md5: '', mediaId: m.id, rating: 'g' },
		{ sourceId: dan.id, sourcePostId: 1, md5: '', mediaId: m.id, rating: 'g' }
	]).returning().all();
	db.insert(postTag).values([{ postId: p1.id, tagId: a.id }, { postId: p2.id, tagId: b.id }]).run();

	addAlias('cat_ears', 'nekomimi');
	addAlias('Neko Ears', 'cat_ears'); // points at an alias: stored on the real target

	expect(withAliases(['nekomimi']).sort()).toEqual(['cat_ears', 'neko_ears', 'nekomimi']);
	expect(withAliases(['neko_ears']).sort()).toEqual(['cat_ears', 'neko_ears', 'nekomimi']);
	expect(withAliases(['dog'])).toEqual(['dog']);
	expect(db.select().from(tag).where(inArray(tag.id, [a.id, b.id])).all().length).toBe(2); // nothing deleted
	expect(siteTags(gel.id, 'nekomimi -nekomimi {nekomimi ~ x} rating:g')).toBe('cat_ears -cat_ears {cat_ears ~ x} rating:g');
	expect(siteTags(dan.id, 'cat_ears')).toBe('nekomimi');
	expect(() => addAlias('a', 'a')).toThrow();
});

test('suggestions: different names for the same pictures on two sites', () => {
	const [x] = db.insert(source).values({ kind: 'gelbooru', name: 'sx', baseUrl: 'https://sx' }).returning().all();
	const [y] = db.insert(source).values({ kind: 'danbooru', name: 'sy', baseUrl: 'https://sy' }).returning().all();
	const [ta, tb, both, ma, mb] = db.insert(tag).values([
		{ name: 'zz_kemo' }, { name: 'zz_animal' }, { name: 'zz_both' }, { name: 'zz_meta_a', type: 'meta' }, { name: 'zz_meta_b', type: 'meta' }
	]).returning().all();
	for (let i = 0; i < 5; i++) {
		const [m] = db.insert(media).values({ sha256: `s${i}`, md5: `s${i}`, ext: 'jpg', width: 1, height: 1, size: 1, rating: 'g' }).returning().all();
		const [px, py] = db.insert(post).values([
			{ sourceId: x.id, sourcePostId: i, md5: '', mediaId: m.id, rating: 'g' },
			{ sourceId: y.id, sourcePostId: i, md5: '', mediaId: m.id, rating: 'g' }
		]).returning().all();
		db.insert(postTag).values([
			{ postId: px.id, tagId: ta.id }, { postId: py.id, tagId: tb.id },
			{ postId: px.id, tagId: both.id }, { postId: py.id, tagId: both.id }, // same name on both: never a pair
			{ postId: px.id, tagId: ma.id }, { postId: py.id, tagId: mb.id } // meta: skipped
		]).run();
	}
	// zz_wide on 10 pictures of site x, zz_narrow on 5 of them on site y: a subset, not an alias
	const [wide, narrow] = db.insert(tag).values([{ name: 'zz_wide' }, { name: 'zz_narrow' }]).returning().all();
	for (let i = 5; i < 15; i++) {
		const [m] = db.insert(media).values({ sha256: `s${i}`, md5: `s${i}`, ext: 'jpg', width: 1, height: 1, size: 1, rating: 'g' }).returning().all();
		const [px, py] = db.insert(post).values([
			{ sourceId: x.id, sourcePostId: i, md5: '', mediaId: m.id, rating: 'g' },
			{ sourceId: y.id, sourcePostId: i, md5: '', mediaId: m.id, rating: 'g' }
		]).returning().all();
		db.insert(postTag).values(i < 10 ? [{ postId: px.id, tagId: wide.id }, { postId: py.id, tagId: narrow.id }] : [{ postId: px.id, tagId: wide.id }]).run();
	}
	saveAliasPairs();
	const zz = () => aliasSuggestions().filter((s) => s.a.startsWith('zz_'));
	expect(zz().map((s) => [s.a, s.b, s.shared])).toEqual([['zz_animal', 'zz_kemo', 5]]);
	rejectSuggestion('zz_kemo', 'zz_animal');
	expect(zz()).toEqual([]);
});
