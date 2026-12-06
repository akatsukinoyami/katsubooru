// Sets of pictures: comics from site pools (merged across sites), variants and related pictures.
// See PLAN.md "Image sets".
import { and, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import { db, schema } from './db/index.ts';
import { rmSync } from 'node:fs';
import { strictest } from '../rating.ts';
import { ingest, lastPostId, mediaPath, mediaSince, recountTags, recountTagsInParts, thumbPath } from './ingest.ts';
import { hamming, phashFile, worstBlock } from './phash.ts';
import { hasAnyTag } from './search.ts';
import { ADAPTERS } from './sources/index.ts';
import type { SitePool, SourceRow } from './sources/types.ts';

const { imageSet, setSource, setPage, post, media, source } = schema;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Two site pools are one comic when they share at least half of the smaller one (and 2+ pages). */
export const sameComic = (shared: number, sizeA: number, sizeB: number) => {
	const smaller = Math.min(sizeA, sizeB);
	return shared * 2 >= smaller && (shared >= 2 || smaller === 1);
};

/** One page order from several pools: the first list's order, other pages go after their neighbour. */
export function mergeOrder(lists: string[][]): string[] {
	const order: string[] = [];
	for (const list of lists) {
		let prev = -1;
		for (const key of list) {
			const at = order.indexOf(key);
			if (at >= 0) prev = at;
			else order.splice(++prev, 0, key);
		}
	}
	return order;
}

// ---- Worker steps ----

/** Worker step: pHash for up to 100 media, then merge each with its near-duplicate. '' = could not hash (do not retry). */
export async function hashMedia() {
	const rows = db.select().from(media).where(isNull(media.phash)).limit(1000).all();
	// ffmpeg runs 8 at a time: the mini PC has the cores. The merge below stays one by one (it moves posts, deletes files).
	for (let i = 0; i < rows.length; i += 8) {
		await Promise.all(rows.slice(i, i + 8).map(async (m) => {
			m.phash = await phashFile(mediaPath(m.sha256, m.ext)).catch((e) => (console.error(`phash: media ${m.id}:`, e), ''));
			db.update(media).set({ phash: m.phash }).where(eq(media.id, m.id)).run();
		}));
	}
	const all = rows.length ? stillHashes() : [];
	for (const m of rows) {
		if (!m.phash || !all.some((o) => o.id === m.id)) continue; // no hash, or already merged into another one of this batch
		try {
			const dropped = await mergeNearDuplicate(m, all);
			if (dropped) all.splice(all.findIndex((o) => o.id === dropped), 1);
		} catch (e) {
			console.error(`merge: media ${m.id}:`, e);
		}
	}
	if (rows.length) console.log(`phash: ${rows.length} media`);
}

// Only the columns the merge filter needs. Read once per batch: it is every media.
const stillHashes = () => db.select({ id: media.id, phash: media.phash, width: media.width, height: media.height, ext: media.ext }).from(media)
	.where(sql`${media.phash} != ''`).all().filter((o) => STILL.has(o.ext));

type MediaRow = typeof media.$inferSelect;
// Videos and gifs: one frame says too little. shortcut: never merged; compare a few frames if video dupes pile up.
export const STILL = new Set(['jpg', 'jpeg', 'png', 'webp', 'avif']);
const SAME_BLOCK = 12; // max worstBlock for one picture: recompression gives up to ~7, a small edit 15+ (PLAN.md)

/** The file to keep: more pixels, then lossless, then the bigger file. */
const better = (a: MediaRow, b: MediaRow) =>
	a.width * a.height - b.width * b.height || +(a.ext === 'png') - +(b.ext === 'png') || a.size - b.size;

/**
 * Same picture as another media (close pHash, same aspect, every block close)? Then keep the best file,
 * move all posts to it and delete the other file. Its posts keep their own md5, so sets and dedupe still find it.
 */
/** Returns the id of the deleted media, if any. */
async function mergeNearDuplicate(m: MediaRow, all: ReturnType<typeof stillHashes>) {
	if (!STILL.has(m.ext) || !m.phash) return;
	const aspect = m.width / m.height;
	const near = all
		.filter((o) => o.id !== m.id && hamming(m.phash!, o.phash!) <= NEAR && Math.abs(o.width / o.height / aspect - 1) <= ASPECT)
		.sort((a, b) => hamming(m.phash!, a.phash!) - hamming(m.phash!, b.phash!));
	for (const { id } of near) {
		const o = db.select().from(media).where(eq(media.id, id)).get();
		if (!o) continue;
		if ((await worstBlock(mediaPath(m.sha256, m.ext), mediaPath(o.sha256, o.ext))) > SAME_BLOCK) continue;
		const [keep, drop] = better(m, o) >= 0 ? [m, o] : [o, m];
		db.transaction((tx) => {
			tx.update(post).set({ mediaId: keep.id }).where(eq(post.mediaId, drop.id)).run();
			tx.update(media).set({ rating: strictest(keep.rating, drop.rating) }).where(eq(media.id, keep.id)).run();
			tx.delete(media).where(eq(media.id, drop.id)).run();
		}, { behavior: 'immediate' });
		rmSync(mediaPath(drop.sha256, drop.ext), { force: true });
		rmSync(thumbPath(drop.sha256), { force: true });
		recountTags(sql`${keep.id}`);
		console.log(`merge: media ${drop.id} into ${keep.id} (same picture, kept the better file)`);
		return drop.id;
	}
}

/** md5 of each page post. From our DB when we have the post, else one site request per 100 posts (no file download). */
async function pageMd5s(src: SourceRow, ids: number[]) {
	const md5 = new Map<number, string>();
	for (let i = 0; i < ids.length; i += 500) {
		const known = db.select({ sid: post.sourcePostId, md5: post.md5 }).from(post)
			.where(and(eq(post.sourceId, src.id), inArray(post.sourcePostId, ids.slice(i, i + 500)))).all();
		for (const k of known) md5.set(k.sid, k.md5);
	}
	const a = ADAPTERS[src.kind];
	const todo = ids.filter((id) => !md5.has(id));
	for (let i = 0; a.idsQueries && i < todo.length; i += 100) {
		for (const q of a.idsQueries(todo.slice(i, i + 100))) {
			for (const p of (await a.fetchAfter(src, q, 0)).posts) md5.set(p.id, p.md5);
		}
	}
	return md5;
}

/** Save one site pool with its pages, then merge its set with other sets of the same comic. */
function savePool(tx: Tx, src: SourceRow, pool: SitePool, md5: Map<number, string>) {
	let ss = tx.select().from(setSource).where(and(eq(setSource.sourceId, src.id), eq(setSource.sourceSetId, pool.id))).get();
	if (ss) tx.update(setSource).set({ title: pool.title }).where(eq(setSource.id, ss.id)).run();
	else {
		const [set] = tx.insert(imageSet).values({ title: pool.title }).returning().all();
		[ss] = tx.insert(setSource).values({ setId: set.id, sourceId: src.id, sourceSetId: pool.id, title: pool.title }).returning().all();
	}
	// The site may reorder or add pages: replace them all.
	tx.delete(setPage).where(eq(setPage.setSourceId, ss.id)).run();
	const pages = pool.postIds.map((sourcePostId, position) => ({ setSourceId: ss.id, position, sourcePostId, md5: md5.get(sourcePostId) ?? null }));
	for (let i = 0; i < pages.length; i += 500) tx.insert(setPage).values(pages.slice(i, i + 500)).run();

	const size = (id: number) => tx.all<{ n: number }>(sql`SELECT count(DISTINCT md5) AS n FROM set_page WHERE set_source_id = ${id}`)[0].n;
	const mine = size(ss.id);
	const others = tx.all<{ id: number; setId: number; shared: number }>(sql`
		SELECT o.id, o.set_id AS setId, count(DISTINCT b.md5) AS shared FROM set_page a
		JOIN set_page b ON b.md5 = a.md5 JOIN set_source o ON o.id = b.set_source_id
		WHERE a.set_source_id = ${ss.id} AND o.set_id != ${ss.setId} GROUP BY o.id`);
	const merge = [...new Set(others.filter((o) => sameComic(o.shared, mine, size(o.id))).map((o) => o.setId))];
	if (!merge.length) return;
	// The older set stays (its id and title); the others move into it.
	const [target, ...rest] = [ss.setId, ...merge].sort((x, y) => x - y);
	for (const id of rest) {
		const old = tx.select().from(imageSet).where(eq(imageSet.id, id)).get()!;
		tx.update(setSource).set({ setId: target }).where(eq(setSource.setId, id)).run();
		if (old.fetchMissing) tx.update(imageSet).set({ fetchMissing: true }).where(eq(imageSet.id, target)).run();
		tx.delete(imageSet).where(eq(imageSet.id, id)).run();
	}
	console.log(`sets ${rest.join(', ')} merged into set ${target}`);
}

/** Worker step: read the site pools of up to 100 new posts per source. */
export async function syncPools() {
	for (const src of db.select().from(source).where(eq(source.enabled, true)).all()) {
		const a = ADAPTERS[src.kind];
		if (!a.pools) continue;
		const rows = db.select({ id: post.id, sid: post.sourcePostId }).from(post)
			.where(and(eq(post.sourceId, src.id), isNull(post.poolsAt))).limit(100).all();
		if (!rows.length) continue;
		try {
			const pools = await a.pools(src, rows.map((r) => r.sid));
			const md5 = await pageMd5s(src, [...new Set(pools.flatMap((p) => p.postIds))]);
			db.transaction((tx) => {
				for (const p of pools) savePool(tx, src, p, md5);
				tx.update(post).set({ poolsAt: new Date() }).where(inArray(post.id, rows.map((r) => r.id))).run();
			}, { behavior: 'immediate' });
			console.log(`[${src.name}] pools: ${rows.length} posts, ${pools.length} pools`);
		} catch (e) {
			console.error(`[${src.name}] pools:`, e);
		}
	}
}

/** Variant groups of these media go back to "not checked": the worker builds them again (now as a comic or not). */
function regroup(tx: Tx, ids: number[]) {
	const list = sql.join(ids.map((id) => sql`${id}`), sql`, `);
	tx.run(sql`UPDATE media SET variant_of = NULL WHERE id IN (${list})
		OR variant_of IN (SELECT variant_of FROM media WHERE id IN (${list}) AND variant_of IS NOT NULL)`);
}

/**
 * A set made by hand from media in this order (a variant group that is really a comic).
 * Its pool has a negative id: site pool sync never touches it, and two hand-made sets never clash.
 */
export function makeSet(title: string, mediaIds: number[]) {
	return db.transaction((tx) => {
		const pages = mediaIds.flatMap((id) => tx.select({ sourceId: post.sourceId, sid: post.sourcePostId, md5: post.md5 })
			.from(post).where(eq(post.mediaId, id)).orderBy(post.id).limit(1).all());
		if (pages.length < 2) throw new Error('A set needs at least 2 pages');
		const [set] = tx.insert(imageSet).values({ title }).returning().all();
		const [ss] = tx.insert(setSource).values({ setId: set.id, sourceId: pages[0].sourceId, sourceSetId: -set.id, title }).returning().all();
		tx.insert(setPage).values(pages.map((p, position) => ({ setSourceId: ss.id, position, sourcePostId: p.sid, md5: p.md5 }))).run();
		regroup(tx, mediaIds);
		return set.id;
	}, { behavior: 'immediate' });
}

/** Undo makeSet: the hand-made pool goes; the set too when no site pool is left. Its media become variants again. */
export function unmakeSet(setId: number) {
	const ids = pagesOf(setId, sql`1`).flatMap((p) => (p.mediaId ? [p.mediaId] : []));
	db.transaction((tx) => {
		tx.delete(setSource).where(and(eq(setSource.setId, setId), sql`${setSource.sourceSetId} < 0`)).run();
		if (!tx.select().from(setSource).where(eq(setSource.setId, setId)).get()) tx.delete(imageSet).where(eq(imageSet.id, setId)).run();
		if (ids.length) regroup(tx, ids);
	}, { behavior: 'immediate' });
}

/** Worker step: download the missing pages of sets where the button was pressed. */
export async function fetchMissingPages() {
	const sets = db.select({ id: imageSet.id }).from(imageSet).where(eq(imageSet.fetchMissing, true)).all();
	const since = lastPostId();
	for (const s of sets) {
		const missing = pagesOf(s.id, sql`1`).filter((p) => !p.mediaId);
		let n = 0;
		for (const src of db.select().from(source).where(eq(source.enabled, true)).all()) {
			const a = ADAPTERS[src.kind];
			const ids = missing.filter((p) => p.sourceId === src.id).map((p) => p.sourcePostId);
			try {
				for (let i = 0; a.idsQueries && i < ids.length; i += 100) {
					for (const q of a.idsQueries(ids.slice(i, i + 100))) {
						for (const p of (await a.fetchAfter(src, q, 0)).posts) if (['new', 'linked'].includes(await ingest(src, p))) n++;
					}
				}
			} catch (e) {
				console.error(`set ${s.id}: fetch missing pages from ${src.name}:`, e);
			}
		}
		console.log(`set ${s.id}: ${n} of ${missing.length} missing pages fetched`);
		// Cleared on error too, so a dead page does not retry forever. The user can press again.
		db.update(imageSet).set({ fetchMissing: false }).where(eq(imageSet.id, s.id)).run();
	}
	if (sets.length) await recountTagsInParts(mediaSince(since));
}

// ---- Reading ----

/** SQL: media `m` this viewer may see. Unsafe (for anonymous) and blacklisted media are hidden. */
export const visibleSql = (unsafe: boolean, blacklist: string[]) => sql.join([
	unsafe ? sql`1` : sql`m.rating = 'g'`,
	blacklist.length ? sql`NOT ${hasAnyTag(blacklist)}` : sql`1`
], sql` AND `);

type Page = { mediaId: number | null; ok: boolean; sourceId: number; sourcePostId: number };

/** Pages of a set in one order, merged from all its site pools. */
function pagesOf(setId: number, visible: SQL): Page[] {
	const rows = db.all<{ ss: number; sourceId: number; sid: number; md5: string | null }>(sql`
		SELECT ss.id AS ss, ss.source_id AS sourceId, sp.source_post_id AS sid, sp.md5 FROM set_source ss
		JOIN set_page sp ON sp.set_source_id = ss.id WHERE ss.set_id = ${setId} ORDER BY ss.id, sp.position`);
	// A page is its md5, so the same page from two sites is one page. Without md5: the site post.
	const keyOf = (r: (typeof rows)[number]) => r.md5 ?? `${r.sourceId}:${r.sid}`;
	const lists = Map.groupBy(rows, (r) => r.ss);
	const order = mergeOrder([...lists.values()].sort((a, b) => b.length - a.length).map((l) => l.map(keyOf)));
	const first = new Map(rows.map((r) => [keyOf(r), r] as const).reverse());
	const md5s = [...new Set(rows.flatMap((r) => (r.md5 ? [r.md5] : [])))];
	const found = new Map<string, { id: number; ok: number }>();
	for (let i = 0; i < md5s.length; i += 500) {
		for (const m of db.all<{ id: number; md5: string; ok: number }>(sql`
			SELECT DISTINCT m.id, p.md5, (${visible}) AS ok FROM post p JOIN media m ON m.id = p.media_id
			WHERE p.md5 IN (${sql.join(md5s.slice(i, i + 500).map((x) => sql`${x}`), sql`, `)})`)) found.set(m.md5, m);
	}
	return order.map((key) => {
		const r = first.get(key)!;
		const m = r.md5 ? found.get(r.md5) : undefined;
		return { mediaId: m?.id ?? null, ok: !!m?.ok, sourceId: r.sourceId, sourcePostId: r.sid };
	});
}

/** A page as the viewer gets it. mediaId is null when the page is missing or hidden. */
export type SetItem = { mediaId: number | null; state: 'ok' | 'hidden' | 'missing' };

export function setItems(setId: number, unsafe: boolean, blacklist: string[]): SetItem[] {
	return pagesOf(setId, visibleSql(unsafe, blacklist)).map((p) =>
		!p.mediaId ? { mediaId: null, state: 'missing' } : p.ok ? { mediaId: p.mediaId, state: 'ok' } : { mediaId: null, state: 'hidden' });
}

/** Sets that have this media as a page (on any site). */
export function setsOfMedia(mediaId: number) {
	return db.all<{ id: number; title: string; fetchMissing: number }>(sql`
		SELECT DISTINCT s.id, s.title, s.fetch_missing AS fetchMissing FROM set_page sp
		JOIN set_source ss ON ss.id = sp.set_source_id JOIN image_set s ON s.id = ss.set_id
		WHERE sp.md5 IN (SELECT md5 FROM post WHERE media_id = ${mediaId})`);
}

type Hashed = { id: number; phash: string; width: number; height: number; variantOf: number | null };
const hashed = () => db.all<Hashed>(sql`SELECT id, phash, width, height, variant_of AS variantOf FROM media WHERE phash != ''`);

/** Media with a parent/child link to this one on a site. */
const linkedIds = (id: number) => new Set(db.all<{ id: number }>(sql`
	SELECT DISTINCT p.media_id AS id FROM post mine JOIN post p ON p.source_id = mine.source_id AND (
		p.parent_id = mine.source_post_id OR p.source_post_id = mine.parent_id OR p.parent_id = mine.parent_id)
	WHERE mine.media_id = ${id} AND p.media_id != ${id}`).map((r) => r.id));

/** The first set (comic) this media is a page of, or null. */
const setOf = (id: number) => db.all<{ id: number | null }>(sql`
	SELECT min(ss.set_id) AS id FROM post p JOIN set_page sp ON sp.md5 = p.md5 JOIN set_source ss ON ss.id = sp.set_source_id
	WHERE p.media_id = ${id}`)[0].id;

/** Ids in `all` that are variants of `m` (rule in PLAN.md "Image sets"). */
function nearIds(m: Omit<Hashed, 'variantOf'>, all: Hashed[], linked: Set<number>) {
	const aspect = m.width / m.height;
	return all.filter((o) => {
		if (o.id === m.id) return false;
		const d = hamming(m.phash, o.phash);
		return linked.has(o.id) ? d <= NEAR_LINKED : d <= NEAR && Math.abs(o.width / o.height / aspect - 1) <= ASPECT;
	}).map((o) => o.id);
}

/**
 * Worker step: put up to 200 media in groups, oldest first, so search shows one picture per group.
 * Comic: all its pages go in the group of its first page we have. Else one group of close pictures and
 * site parent/child links; when a media joins two groups, they become one (the lowest id stays).
 * Waits for the site pools, so a comic page is never taken for a variant (CG pages share one background).
 */
export function markVariants() {
	const poolSites = db.select().from(source).where(eq(source.enabled, true)).all().filter((s) => ADAPTERS[s.kind].pools).map((s) => sql`${s.id}`);
	const todo = db.all<Omit<Hashed, 'variantOf'>>(sql`
		SELECT id, phash, width, height FROM media m WHERE variant_of IS NULL AND phash IS NOT NULL
		AND NOT EXISTS (SELECT 1 FROM post WHERE media_id = m.id AND pools_at IS NULL AND source_id IN (${sql.join([sql`-1`, ...poolSites], sql`, `)}))
		ORDER BY id LIMIT 200`);
	if (!todo.length) return;
	// shortcut: 200 × all hashes per loop, like the merge step. Keep hashes in memory when media passes ~100k.
	const all = hashed();
	const group = new Map(db.all<{ id: number; g: number | null }>(sql`SELECT id, variant_of AS g FROM media`).map((r) => [r.id, r.g]));
	const doneSets = new Set<number>();
	for (const m of todo) {
		const set = setOf(m.id);
		if (set && doneSets.has(set)) continue;
		if (set) {
			doneSets.add(set);
			// Whole set again: a new page can come before the old first page.
			const pages = [...new Set(pagesOf(set, sql`1`).flatMap((p) => (p.mediaId ? [p.mediaId] : [])))];
			db.update(media).set({ variantOf: pages[0] }).where(inArray(media.id, pages)).run();
			for (const id of pages) group.set(id, pages[0]);
			continue;
		}
		const linked = linkedIds(m.id);
		const touched = new Set([...linked, ...(m.phash ? nearIds(m, all, linked) : [])].flatMap((id) => group.get(id) ?? []));
		const first = Math.min(m.id, ...touched);
		touched.delete(first);
		if (touched.size) {
			db.update(media).set({ variantOf: first }).where(inArray(media.variantOf, [...touched])).run();
			for (const [id, g] of group) if (g != null && touched.has(g)) group.set(id, first);
		}
		db.update(media).set({ variantOf: first }).where(eq(media.id, m.id)).run();
		group.set(m.id, first);
	}
	console.log(`variants: ${todo.length} media checked`);
}

const NEAR = 8; // max pHash distance for the same picture without a site link
const NEAR_LINKED = 12; // with a parent/child link on a site
const ASPECT = 0.03; // max aspect ratio difference without a site link

/**
 * The worker's group of this media (same list from every member), ordered by post date. Only media this viewer may see.
 * Not grouped yet: close pictures and site links of this one.
 */
export function variantsOf(m: { id: number; phash: string | null; width: number; height: number }, unsafe: boolean, blacklist: string[]) {
	const g = db.all<{ g: number | null }>(sql`SELECT variant_of AS g FROM media WHERE id = ${m.id}`)[0]?.g;
	const ids = g != null
		? db.all<{ id: number }>(sql`SELECT id FROM media WHERE variant_of = ${g}`).map((r) => r.id)
		: (() => { const linked = linkedIds(m.id); return [m.id, ...linked, ...(m.phash ? nearIds({ ...m, phash: m.phash }, hashed(), linked) : [])]; })();
	// The list holds this media too (the viewer marks it); one item alone is no list.
	return ids.length < 2 ? [] : db.all<{ id: number }>(sql`
		SELECT m.id FROM media m WHERE m.id IN (${sql.join(ids.map((x) => sql`${x}`), sql`, `)}) AND ${visibleSql(unsafe, blacklist)}
		ORDER BY (SELECT min(posted_at) FROM post WHERE media_id = m.id), m.id`).map((r) => r.id);
}
