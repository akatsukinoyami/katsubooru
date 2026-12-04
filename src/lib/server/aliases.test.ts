import { expect, test } from 'bun:test';
import { db, schema } from './db';
import { addAlias, siteTags, withAliases } from './aliases';

const { source, tag, media, post, postTag } = schema;

test('aliases group names; tags stay; each site gets the name it uses', () => {
	const [gel] = db.insert(source).values({ kind: 'gelbooru', name: 'g', baseUrl: 'https://x' }).returning().all();
	const [dan] = db.insert(source).values({ kind: 'danbooru', name: 'd', baseUrl: 'https://y' }).returning().all();
	const [a, b] = db.insert(tag).values([{ name: 'cat_ears' }, { name: 'nekomimi' }]).returning().all();
	const [m] = db.insert(media).values({ sha256: 'zz', md5: 'zz', ext: 'jpg', width: 1, height: 1, size: 1, rating: 'g' }).returning().all();
	const [p1, p2] = db.insert(post).values([
		{ sourceId: gel.id, sourcePostId: 1, mediaId: m.id, rating: 'g' },
		{ sourceId: dan.id, sourcePostId: 1, mediaId: m.id, rating: 'g' }
	]).returning().all();
	db.insert(postTag).values([{ postId: p1.id, tagId: a.id }, { postId: p2.id, tagId: b.id }]).run();

	addAlias('cat_ears', 'nekomimi');
	addAlias('Neko Ears', 'cat_ears'); // points at an alias: stored on the real target

	expect(withAliases(['nekomimi']).sort()).toEqual(['cat_ears', 'neko_ears', 'nekomimi']);
	expect(withAliases(['neko_ears']).sort()).toEqual(['cat_ears', 'neko_ears', 'nekomimi']);
	expect(withAliases(['dog'])).toEqual(['dog']);
	expect(db.select().from(tag).all().length).toBe(2); // nothing deleted
	expect(siteTags(gel.id, 'nekomimi -nekomimi {nekomimi ~ x} rating:g')).toBe('cat_ears -cat_ears {cat_ears ~ x} rating:g');
	expect(siteTags(dan.id, 'cat_ears')).toBe('nekomimi');
	expect(() => addAlias('a', 'a')).toThrow();
});
