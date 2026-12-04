import { sql, type SQL } from 'drizzle-orm';
import { db } from './db';
import type { ParsedQuery } from '../query';
import type { Rating } from './db/schema';

export const PAGE_SIZE = 60;

export const hasAnyTag = (names: string[]) => sql`EXISTS (
	SELECT 1 FROM post p JOIN post_tag pt ON pt.post_id = p.id JOIN tag t ON t.id = pt.tag_id
	WHERE p.media_id = m.id AND (t.name IN (${sql.join(names.map((n) => sql`${n}`), sql`, `)})
		OR t.id IN (SELECT tag_id FROM tag_alias WHERE name IN (${sql.join(names.map((n) => sql`${n}`), sql`, `)}))))`;

// Site names are matched like tags: lower case, spaces as `_`.
const onSite = (name: string) => sql`EXISTS (
	SELECT 1 FROM post p JOIN source s ON s.id = p.source_id
	WHERE p.media_id = m.id AND lower(replace(s.name, ' ', '_')) = ${name})`;

export type MediaRow = { id: number; sha256: string; ext: string; rating: Rating; width: number; height: number };

/** `unsafe = false` forces general-only. This is the server-side safe filter, keep it here. */
export function searchMedia(q: ParsedQuery, unsafe: boolean, page: number): MediaRow[] {
	const where: SQL[] = [sql`1 = 1`];
	if (!unsafe) where.push(sql`m.rating = 'g'`);
	if (q.rating) where.push(sql`m.rating = ${q.rating}`);
	for (const g of q.groups) where.push(hasAnyTag(g));
	if (q.exclude.length) where.push(sql`NOT ${hasAnyTag(q.exclude)}`);
	for (const s of q.sources) where.push(onSite(s));
	for (const s of q.notSources) where.push(sql`NOT ${onSite(s)}`);
	return db.all<MediaRow>(sql`
		SELECT m.id, m.sha256, m.ext, m.rating, m.width, m.height FROM media m
		WHERE ${sql.join(where, sql` AND `)}
		ORDER BY m.id DESC LIMIT ${PAGE_SIZE + 1} OFFSET ${(page - 1) * PAGE_SIZE}`);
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
