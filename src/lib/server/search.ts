import { sql, type SQL } from 'drizzle-orm';
import { withAliases } from './aliases';
import { db } from './db';
import type { ParsedQuery } from '../query';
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

// Site names are matched like tags: lower case, spaces as `_`.
const onSite = (name: string, m: string) => sql`EXISTS (
	SELECT 1 FROM post p JOIN source s ON s.id = p.source_id
	WHERE p.media_id = ${sql.raw(m)}.id AND lower(replace(s.name, ' ', '_')) = ${name})`;

export type MediaRow = { id: number; sha256: string; ext: string; rating: Rating; width: number; height: number; kind: MediaKind };

/**
 * `unsafe = false` forces general-only. This is the server-side safe filter, keep it here.
 * A variant is hidden when the first media of its group is in the same results (it is on that media's page).
 */
function matchSql(q: ParsedQuery, unsafe: boolean, m: string) {
	const a = sql.raw(m), where: SQL[] = [sql`1 = 1`];
	if (!unsafe) where.push(sql`${a}.rating = 'g'`);
	if (q.rating) where.push(sql`${a}.rating = ${q.rating}`);
	for (const g of q.groups) where.push(hasAnyTag(g, m));
	if (q.exclude.length) where.push(sql`NOT ${hasAnyTag(q.exclude, m)}`);
	for (const s of q.sources) where.push(onSite(s, m));
	for (const s of q.notSources) where.push(sql`NOT ${onSite(s, m)}`);
	return sql.join(where, sql` AND `);
}

/** Bytes of all media this query finds (variants too: they are files on disk). */
export const querySize = (q: ParsedQuery) =>
	db.all<{ n: number }>(sql`SELECT coalesce(sum(m.size), 0) AS n FROM media m WHERE ${matchSql(q, true, 'm')}`)[0].n;

/** How many results the search has (for the last page number). Same filter as searchMedia. */
// shortcut: counts all matches on every page view; cache it if big searches get slow.
export const countMedia = (q: ParsedQuery, unsafe: boolean) =>
	db.all<{ n: number }>(sql`SELECT count(*) AS n FROM media m WHERE ${matchSql(q, unsafe, 'm')} AND NOT (coalesce(m.variant_of, m.id) != m.id
		AND EXISTS (SELECT 1 FROM media v WHERE v.id = m.variant_of AND ${matchSql(q, unsafe, 'v')}))`)[0].n;

export function searchMedia(q: ParsedQuery, unsafe: boolean, page: number): MediaRow[] {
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
			SELECT m.id, m.sha256, m.ext, m.rating, m.width, m.height, m.variant_of FROM media m
			WHERE ${matches('m')} AND NOT (coalesce(m.variant_of, m.id) != m.id
				AND EXISTS (SELECT 1 FROM media v WHERE v.id = m.variant_of AND ${matches('v')}))
			ORDER BY m.id DESC LIMIT ${PAGE_SIZE + 1} OFFSET ${(page - 1) * PAGE_SIZE}
		) r ORDER BY r.id DESC`);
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
export function suggestSources(prefix: string, unsafe: boolean) {
	return db.all<{ name: string; type: string; count: number }>(sql`
		SELECT 'source:' || n AS name, 'meta' AS type, count(DISTINCT m.id) AS count FROM (
			SELECT id, lower(replace(name, ' ', '_')) AS n FROM source
		) s JOIN post p ON p.source_id = s.id JOIN media m ON m.id = p.media_id
		WHERE substr(n, 1, ${prefix.length}) = ${prefix} ${unsafe ? sql`` : sql`AND m.rating = 'g'`}
		GROUP BY n ORDER BY count DESC LIMIT 10`);
}
