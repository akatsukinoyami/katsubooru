import { sql, type SQL } from 'drizzle-orm';
import { withAliases } from './aliases';
import { db } from './db';
import { HAS, ORDERS, type Has, type Order, type ParsedQuery } from '../query';
import type { Rating } from './db/schema';
import type { MediaKind } from '../frames';

export const PAGE_SIZE = 60;

// `m` = the media table alias the condition is about.
export const hasAnyTag = (names: string[], m = 'm') => tagIn(withAliases(names), m);
// Site tags or model tags.
const tagIn = (names: string[], m: string) => {
	const list = sql.join(names.map((n) => sql`${n}`), sql`, `);
	return sql`(EXISTS (
	SELECT 1 FROM post p JOIN post_tag pt ON pt.post_id = p.id JOIN tag t ON t.id = pt.tag_id
	WHERE p.media_id = ${sql.raw(m)}.id AND t.name IN (${list})) OR EXISTS (
	SELECT 1 FROM auto_tag a JOIN tag t ON t.id = a.tag_id WHERE a.media_id = ${sql.raw(m)}.id AND t.name IN (${list})))`;
};

// The same as tagIn, as a list of media ids: SQLite starts from a rare tag's few media instead of checking every media.
// For a common tag (1girl) the list is slower than checking media newest first until a page is full.
const FEW = 2000;
const mediaCount = (names: string[]) => db.all<{ n: number }>(sql`SELECT coalesce(sum(media_count), 0) AS n FROM tag
	WHERE name IN (${sql.join(names.map((n) => sql`${n}`), sql`, `)})`)[0].n;
const withTag = (names: string[], m: string) => {
	const list = sql.join(names.map((n) => sql`${n}`), sql`, `);
	return sql`${sql.raw(m)}.id IN (
	SELECT p.media_id FROM tag t JOIN post_tag pt ON pt.tag_id = t.id JOIN post p ON p.id = pt.post_id WHERE t.name IN (${list})
	UNION ALL SELECT a.media_id FROM tag t JOIN auto_tag a ON a.tag_id = t.id WHERE t.name IN (${list}))`;
};

// Site names are matched like tags: lower case, spaces as `_`.
const onSite = (name: string, m: string) => sql`EXISTS (
	SELECT 1 FROM post p JOIN source s ON s.id = p.source_id
	WHERE p.media_id = ${sql.raw(m)}.id AND lower(replace(s.name, ' ', '_')) = ${name})`;

const hasSql = (h: Has, m: string) => {
	const id = sql`${sql.raw(m)}.id`;
	if (h === 'autotags') return sql`EXISTS (SELECT 1 FROM auto_tag a WHERE a.media_id = ${id})`;
	if (h === 'sitetags') return sql`EXISTS (SELECT 1 FROM post p JOIN post_tag pt ON pt.post_id = p.id WHERE p.media_id = ${id})`;
	return sql`EXISTS (SELECT 1 FROM post p JOIN note n ON n.post_id = p.id WHERE p.media_id = ${id})`;
};

export type MediaRow = { id: number; sha256: string; ext: string; rating: Rating; width: number; height: number; kind: MediaKind };

/**
 * `unsafe = false` forces general-only. This is the server-side safe filter, keep it here.
 * A variant is hidden when the first media of its group is in the same results (it is on that media's page).
 */
function matchSql(q: ParsedQuery, unsafe: boolean, m: string) {
	const a = sql.raw(m), where: SQL[] = [sql`1 = 1`];
	if (!unsafe) where.push(sql`${a}.rating = 'g'`);
	if (q.rating) where.push(sql`${a}.rating = ${q.rating}`);
	for (const g of q.groups) {
		const names = withAliases(g);
		where.push(mediaCount(names) < FEW ? withTag(names, m) : tagIn(names, m));
	}
	if (q.exclude.length) where.push(sql`NOT ${hasAnyTag(q.exclude, m)}`);
	for (const s of q.sources) where.push(onSite(s, m));
	for (const s of q.notSources) where.push(sql`NOT ${onSite(s, m)}`);
	for (const h of q.has) where.push(hasSql(h, m));
	for (const h of q.notHas) where.push(sql`NOT ${hasSql(h, m)}`);
	return sql.join(where, sql` AND `);
}

/** Bytes of all media this query finds (variants too: they are files on disk). */
export const querySize = (q: ParsedQuery) =>
	db.all<{ n: number }>(sql`SELECT coalesce(sum(m.size), 0) AS n FROM media m WHERE ${matchSql(q, true, 'm')}`)[0].n;

/** How many results the search has (for the page numbers). Same filter as searchMedia. Stops at `cap` (-1 = no limit). */
export const countMedia = (q: ParsedQuery, unsafe: boolean, cap = -1) =>
	db.all<{ n: number }>(sql`SELECT count(*) AS n FROM (SELECT 1 FROM media m WHERE ${matchSql(q, unsafe, 'm')} AND NOT (coalesce(m.variant_of, m.id) != m.id
		AND EXISTS (SELECT 1 FROM media v WHERE v.id = m.variant_of AND ${matchSql(q, unsafe, 'v')})) LIMIT ${cap})`)[0].n;

// A 32-bit integer hash of (id + seed), the usual xor-shift-multiply mix. SQLite has no xor: a ^ b = (a | b) - (a & b).
function shuffleSql(seed: number) {
	const xs = (x: string) => `((${x}) | ((${x}) >> 16)) - ((${x}) & ((${x}) >> 16))`;
	const mul = (x: string) => `((${x}) * 73244475 % 4294967296)`;
	return sql.raw(xs(mul(xs(mul(xs(`(m.id + ${Math.trunc(seed) || 0})`))))));
}

// Sort key, smallest first; ties go newest first. random: the same seed gives the same order, so pages do not repeat media.
const orderSql = (o: Order | undefined, seed: number) => ({
	id: sql`m.id`,
	id_desc: sql`-m.id`,
	random: shuffleSql(seed),
	filesize: sql`-m.size`,
	mpixels: sql`-m.width * m.height`,
	landscape: sql`-1.0 * m.width / m.height`,
	portrait: sql`1.0 * m.width / m.height`
})[o ?? 'id_desc'];

// The same order as `ord, m.id DESC`, written as an index (primary key, schema.ts media_*): SQLite walks it and stops
// after one page. Sorting by `ord` (-m.id) would filter every media first. Keep the expressions as in schema.ts.
const byIndex = (o: Order | undefined) => ({
	id_desc: sql`m.id DESC`,
	id: sql`m.id`,
	filesize: sql`m.size DESC, m.id DESC`,
	mpixels: sql`m.width * m.height DESC, m.id DESC`,
	landscape: sql`1.0 * m.width / m.height DESC, m.id DESC`,
	portrait: sql`1.0 * m.width / m.height, m.id DESC`
} as Partial<Record<Order, SQL>>)[o ?? 'id_desc'];

export function searchMedia(q: ParsedQuery, unsafe: boolean, page: number, seed = 0): MediaRow[] {
	const matches = (m: string) => matchSql(q, unsafe, m);
	// Kind for the thumbnail border, only for the rows of this page. Variants: only ones this viewer may see.
	// shortcut: the blacklist is not applied to variants, so a frame can point at a hidden variant.
	return db.all<MediaRow>(sql`
		SELECT r.*, CASE
			WHEN EXISTS (SELECT 1 FROM post p JOIN set_page sp ON sp.md5 = p.md5 WHERE p.media_id = r.id) THEN 'set'
			WHEN r.variant_of IS NOT NULL AND EXISTS (SELECT 1 FROM media v WHERE v.variant_of = r.variant_of AND v.id != r.id
				${unsafe ? sql`` : sql`AND v.rating = 'g'`}) THEN 'variants'
			WHEN r.ext IN ('mp4', 'webm') THEN 'video'
			WHEN r.ext = 'gif' THEN 'gif'
			ELSE 'picture' END AS kind
		FROM (
			SELECT m.id, m.sha256, m.ext, m.rating, m.width, m.height, m.variant_of, ${orderSql(q.order, seed)} AS ord FROM media m
			WHERE ${matches('m')} AND NOT (coalesce(m.variant_of, m.id) != m.id
				AND EXISTS (SELECT 1 FROM media v WHERE v.id = m.variant_of AND ${matches('v')}))
			ORDER BY ${byIndex(q.order) ?? sql`ord, m.id DESC`} LIMIT ${PAGE_SIZE + 1} OFFSET ${(page - 1) * PAGE_SIZE}
		) r ORDER BY r.ord, r.id DESC`);
}

/**
 * Search page sidebar, as on Danbooru: the 25 tags most media of this page have, by kind (artist first),
 * with their counts on the whole site.
 */
export function pageTags(ids: number[], unsafe: boolean) {
	if (!ids.length) return [];
	const list = sql.join(ids.map((id) => sql`${id}`), sql`, `);
	return db.all<{ name: string; type: string; count: number }>(sql`
		SELECT t.name, t.type, ${unsafe ? sql`t.media_count` : sql`t.safe_count`} AS count FROM (
			SELECT tag_id, count(*) AS here FROM (
				SELECT p.media_id, pt.tag_id FROM post p JOIN post_tag pt ON pt.post_id = p.id WHERE p.media_id IN (${list})
				UNION SELECT media_id, tag_id FROM auto_tag WHERE media_id IN (${list})
			) GROUP BY tag_id ORDER BY here DESC, tag_id LIMIT 25
		) x JOIN tag t ON t.id = x.tag_id
		ORDER BY CASE t.type WHEN 'artist' THEN 0 WHEN 'copyright' THEN 1 WHEN 'character' THEN 2 WHEN 'general' THEN 3 ELSE 4 END, x.here DESC, t.name`);
}

/** Autocomplete: prefix match, most used first. Anonymous users get safe counts only. */
export function suggestTags(prefix: string, unsafe: boolean) {
	const count = unsafe ? sql`media_count` : sql`safe_count`;
	// Range instead of LIKE so the unique index on name is used.
	return db.all<{ name: string; type: string; count: number }>(sql`
		SELECT name, type, ${count} AS count FROM tag
		WHERE name >= ${prefix} AND name < ${prefix + '￿'} AND ${count} > 0
		ORDER BY ${count} DESC LIMIT 10`);
}

/** `source:` autocomplete: site names as search uses them, with media counts. */
/** `order:` metatags that start with prefix. */
export const suggestOrders = (prefix: string) => ORDERS.filter((o) => o.startsWith(prefix)).map((o) => ({ name: `order:${o}`, type: 'meta' }));

/** `has:` metatags that start with prefix, with how many media each finds. */
export const suggestHas = (prefix: string, unsafe: boolean) =>
	HAS.filter((h) => h.startsWith(prefix)).map((h) => ({
		name: `has:${h}`, type: 'meta',
		count: db.all<{ n: number }>(sql`SELECT count(*) AS n FROM media m WHERE ${hasSql(h, 'm')} ${unsafe ? sql`` : sql`AND m.rating = 'g'`}`)[0].n
	}));

export function suggestSources(prefix: string, unsafe: boolean) {
	return db.all<{ name: string; type: string; count: number }>(sql`
		SELECT 'source:' || n AS name, 'meta' AS type, count(DISTINCT m.id) AS count FROM (
			SELECT id, lower(replace(name, ' ', '_')) AS n FROM source
		) s JOIN post p ON p.source_id = s.id JOIN media m ON m.id = p.media_id
		WHERE substr(n, 1, ${prefix.length}) = ${prefix} ${unsafe ? sql`` : sql`AND m.rating = 'g'`}
		GROUP BY n ORDER BY count DESC LIMIT 10`);
}
