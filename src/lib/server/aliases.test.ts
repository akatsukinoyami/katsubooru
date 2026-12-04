import { expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { db, schema } from './db';
import { aliasIds, mergeTags, siteTags } from './aliases';

const { source, tag, media, post, postTag } = schema;

test('merge moves posts, makes aliases, and queries use them', () => {
	const [gel] = db.insert(source).values({ kind: 'gelbooru', name: 'g', baseUrl: 'https://x' }).returning().all();
	const [dan] = db.insert(source).values({ kind: 'danbooru', name: 'd', baseUrl: 'https://y' }).returning().all();
	const [a, b] = db.insert(tag).values([{ name: 'cat_ears' }, { name: 'neko_ears' }]).returning().all();
	const [m] = db.insert(media).values({ sha256: 'zz', md5: 'zz', ext: 'jpg', width: 1, height: 1, size: 1, rating: 'g' }).returning().all();
	const [p1, p2] = db.insert(post).values([
		{ sourceId: gel.id, sourcePostId: 1, mediaId: m.id, rating: 'g' },
		{ sourceId: dan.id, sourcePostId: 1, mediaId: m.id, rating: 'g' }
	]).returning().all();
	db.insert(postTag).values([{ postId: p1.id, tagId: a.id }, { postId: p2.id, tagId: b.id }]).run();

	mergeTags(a.id, b.id);

	expect(db.select().from(tag).where(eq(tag.id, a.id)).get()).toBeUndefined();
	expect(db.select().from(postTag).where(eq(postTag.postId, p1.id)).all().map((r) => r.tagId)).toEqual([b.id]);
	expect(aliasIds(dan.id, ['cat_ears']).get('cat_ears')).toBe(b.id); // another site's alias still helps
	expect(siteTags(gel.id, 'neko_ears -neko_ears {neko_ears ~ x} rating:g')).toBe('cat_ears -cat_ears {cat_ears ~ x} rating:g');
	expect(siteTags(dan.id, 'neko_ears')).toBe('neko_ears');
	expect(() => mergeTags(b.id, b.id)).toThrow();
});
