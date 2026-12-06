import { expect, test } from 'bun:test';
import { eq, inArray } from 'drizzle-orm';
import { parseQuery } from '../query';
import { db, schema } from './db';
import { querySize, searchMedia } from './search';
import { makeSet, markVariants, setItems, unmakeSet, variantsOf } from './sets';

const { source, media, post, tag, postTag, imageSet, setSource, setPage } = schema;

test('search shows one picture per variant group and per comic', () => {
	const [src] = db.insert(source).values({ kind: 'gelbooru', name: 'vg', baseUrl: 'https://vg' }).returning().all();
	const add = (key: string, phash: string, tags: number[] = [], parentId?: number) => {
		const [m] = db.insert(media).values({ sha256: `v_${key}`, md5: `v_${key}`, ext: 'jpg', width: 100, height: 100, size: 1, rating: 'g', phash }).returning().all();
		const [p] = db.insert(post).values({ sourceId: src.id, sourcePostId: m.id, md5: `v_${key}`, mediaId: m.id, rating: 'g', poolsAt: new Date(), parentId }).returning().all();
		for (const t of tags) db.insert(postTag).values({ postId: p.id, tagId: t }).run();
		return m.id;
	};
	const [common, onlyB] = db.insert(tag).values([{ name: 'v_common' }, { name: 'v_only_b' }]).returning().all();
	const a = add('a', 'ffffffff00000000', [common.id]);
	const b = add('b', 'ffffffff00000001', [common.id, onlyB.id]); // 1 bit from a: variant
	const c = add('c', '00000000ffffffff', [common.id]); // far: own group
	// Far from a in pHash, but a child of a's post on the site: same group.
	const d = add('d', '0000ffff0000ffff', [common.id], a);
	// f is close to e and a child of c: the groups of c and e become one.
	const e = add('e', '5555aaaa5555aaaa');
	const f = add('f', '5555aaaa5555aaab', [], c);
	// Comic: pages far apart in pHash, still one group under the first page.
	const p1 = add('p1', '0f0f0f0f0f0f0f0f', [common.id]);
	const p2 = add('p2', 'f0f0f0f0f0f0f0f0', [common.id]);
	const [set] = db.insert(imageSet).values({ title: 'v comic' }).returning().all();
	const [ss] = db.insert(setSource).values({ setId: set.id, sourceId: src.id, sourceSetId: 1, title: 'v comic' }).returning().all();
	db.insert(setPage).values([{ setSourceId: ss.id, position: 0, sourcePostId: 1, md5: 'v_p1' }, { setSourceId: ss.id, position: 1, sourcePostId: 2, md5: 'v_p2' }]).run();

	markVariants();
	const groups = db.select({ id: media.id, g: media.variantOf }).from(media).where(inArray(media.id, [a, b, c, d, e, f, p1, p2])).all();
	expect(Object.fromEntries(groups.map((r) => [r.id, r.g]))).toEqual({ [a]: a, [b]: a, [c]: c, [d]: a, [e]: c, [f]: c, [p1]: p1, [p2]: p1 });

	expect(variantsOf({ id: d, phash: null, width: 1, height: 1 }, true, [])).toEqual([a, b, d]); // same list from every member
	expect(variantsOf({ id: b, phash: null, width: 1, height: 1 }, true, [])).toEqual([a, b, d]);
	const ids = (q: string) => searchMedia(parseQuery(q), true, 1).map((r) => r.id).sort((x, y) => x - y);
	expect(ids('v_common')).toEqual([a, c, p1]);
	expect(ids('v_only_b')).toEqual([b]); // its group's first media is not in the results: shown
	expect(querySize(parseQuery('v_common'))).toBeGreaterThan(ids('v_common').length); // variants hidden in search still count
	db.delete(media).where(eq(media.id, a)).run();
	expect(ids('v_common')).toEqual([b, c, d, p1]); // first media gone: the variant shows again
});

test('a variant group becomes a hand-made set, and back', () => {
	const [src] = db.insert(source).values({ kind: 'gelbooru', name: 'hs', baseUrl: 'https://hs' }).returning().all();
	const ids = ['x', 'y', 'z'].map((k, i) => {
		const [m] = db.insert(media).values({ sha256: `h_${k}`, md5: `h_${k}`, ext: 'jpg', width: 1, height: 1, size: 1, rating: 'g', phash: `abcd1234abcd123${i}` }).returning().all();
		db.insert(post).values({ sourceId: src.id, sourcePostId: 900 + i, md5: `h_${k}`, mediaId: m.id, rating: 'g', poolsAt: new Date() }).run();
		return m.id;
	});
	markVariants();
	const groupOf = () => db.select({ v: media.variantOf }).from(media).where(inArray(media.id, ids)).all().map((r) => r.v);
	expect(groupOf()).toEqual([ids[0], ids[0], ids[0]]);
	const kind = () => searchMedia(parseQuery(''), true, 1).find((m) => m.id === ids[0])?.kind;
	expect(kind()).toBe('variants');

	const setId = makeSet('hand comic', ids);
	expect(groupOf()).toEqual([null, null, null]); // the worker regroups them
	expect(setItems(setId, true, []).map((i) => i.mediaId)).toEqual(ids);
	markVariants();
	expect(groupOf()).toEqual([ids[0], ids[0], ids[0]]); // now one comic group
	expect(searchMedia(parseQuery(''), true, 1).filter((m) => ids.includes(m.id)).map((m) => m.id)).toEqual([ids[0]]);
	expect(kind()).toBe('set');

	unmakeSet(setId);
	expect(db.select().from(imageSet).where(eq(imageSet.id, setId)).get()).toBeUndefined();
	expect(groupOf()).toEqual([null, null, null]);
	expect(() => makeSet('one page', [ids[0]])).toThrow();
});

test('order: sorts; random with one seed gives the same order, a new seed another', () => {
	const ids = (q: string, seed = 0) => searchMedia(parseQuery(q), true, 1, seed).map((r) => r.id);
	const all = ids('');
	expect(ids('order:id')).toEqual([...all].reverse());
	const sizes = searchMedia(parseQuery('order:mpixels'), true, 1).map((r) => r.width * r.height);
	expect(sizes).toEqual([...sizes].sort((x, y) => y - x));
	expect(ids('order:random', 7)).toEqual(ids('order:random', 7));
	expect([...ids('order:random', 7)].sort()).toEqual([...all].sort());
	expect(ids('order:random', 7)).not.toEqual(ids('order:random', 8));
});
