import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { eq, inArray, or, sql } from 'drizzle-orm';
import { ALIAS_PAIRS_PATH } from './config';
import { normTag } from '../query';
import { db, schema } from './db';
import { msg } from '#lib/i18n.ts';

const { tagAlias } = schema;

const targetOf = (name: string) => db.select({ t: tagAlias.target }).from(tagAlias).where(eq(tagAlias.name, name)).get()?.t;

/** `name` becomes another name of `target`. Tags and posts are not touched. */
export function addAlias(rawName: string, rawTarget: string) {
	const name = normTag(rawName);
	const target = targetOf(normTag(rawTarget)) ?? normTag(rawTarget); // keep one level: point at the real target
	if (!name || !target || name === target) throw new Error(msg('Pick two different tags'));
	db.transaction((tx) => {
		tx.update(tagAlias).set({ target }).where(eq(tagAlias.target, name)).run(); // name's own aliases follow it
		tx.insert(tagAlias).values({ name, target }).onConflictDoUpdate({ target: tagAlias.name, set: { target } }).run();
	}, { behavior: 'immediate' });
}

/** The names plus every name in their alias groups. */
export function withAliases(names: string[]) {
	if (!names.length) return names;
	const rows = db.select().from(tagAlias).where(or(inArray(tagAlias.name, names), inArray(tagAlias.target, names))).all();
	const targets = [...new Set([...names, ...rows.map((r) => r.target)])];
	const more = db.select({ name: tagAlias.name }).from(tagAlias).where(inArray(tagAlias.target, targets)).all();
	return [...new Set([...targets, ...more.map((r) => r.name)])];
}

/** Write our tag names in a query the way this site calls them: the group name it has most posts with. */
export function siteTags(sourceId: number, query: string) {
	return query.replace(/(^|[\s{~-])([^\s{}~:-][^\s{}~:]*)(?=$|[\s}])/g, (m, pre: string, word: string) => {
		const group = withAliases([word.toLowerCase()]);
		if (group.length < 2) return m;
		// shortcut: a site that uses several names of the group is asked for the top one only.
		const best = db.all<{ name: string }>(sql`
			SELECT t.name FROM tag t JOIN post_tag pt ON pt.tag_id = t.id JOIN post p ON p.id = pt.post_id
			WHERE p.source_id = ${sourceId} AND t.name IN (${sql.join(group.map((n) => sql`${n}`), sql`, `)})
			GROUP BY t.name ORDER BY count(*) DESC LIMIT 1`)[0];
		return best ? pre + best.name : m;
	});
}

export type Suggestion = { a: string; b: string; aCount: number; bCount: number; shared: number; samples: number[] };

// Start values from PLAN.md; tune on real data.
const MIN_SHARED = 5;
const MIN_SCORE = 0.8;

type Pair = { a: string; b: string; shared: number; na: number; nb: number; ms: string };

/**
 * Pairs of tags that look like two names of one thing: on the same pictures, tag A only on site X's post,
 * tag B only on site Y's post. Score = shared / the smaller count, both counted on pictures from X and Y.
 * Same tag type only, no meta (meta tags are site bookkeeping: `translated` vs `translation_request`).
 * The worker finds the candidate pairs and saves them for the admin page.
 */
export function saveAliasPairs() {
	// Slow on big data (Mac: 2.4 s per 10k multi-site pictures, NAS ~10x slower), so the worker runs it, not the page.
	// ms = which sites have each picture. xo = tag t is on site s, but not on site s2 that has the same picture.
	// CROSS JOIN fixes the join order: else SQLite walks every post of a popular tag (the old query hung the NAS).
	const rows = db.all<Pair>(sql`
		WITH ms AS MATERIALIZED (
			SELECT DISTINCT media_id AS m, source_id AS s FROM post
			WHERE media_id IN (SELECT media_id FROM post GROUP BY media_id HAVING count(DISTINCT source_id) > 1)
		),
		xo AS MATERIALIZED (
			SELECT DISTINCT a.m, a.s, pt.tag_id AS t, b.s AS s2
			FROM ms a JOIN ms b ON b.m = a.m AND b.s <> a.s
			JOIN post p ON p.media_id = a.m AND p.source_id = a.s JOIN post_tag pt ON pt.post_id = p.id
			WHERE NOT EXISTS (SELECT 1 FROM post q CROSS JOIN post_tag qt ON qt.post_id = q.id AND qt.tag_id = pt.tag_id
				WHERE q.media_id = a.m AND q.source_id = b.s)
		),
		pair AS (
			SELECT a.t AS ta, a.s AS sa, b.t AS tb, b.s AS sb, count(DISTINCT a.m) AS shared, group_concat(DISTINCT a.m) AS ms
			FROM xo a JOIN xo b ON b.m = a.m AND b.s = a.s2 AND b.s2 = a.s AND b.s > a.s
			GROUP BY ta, sa, tb, sb HAVING shared >= ${MIN_SHARED}
		),
		-- Pictures with tag t on site s that site s2 also has: the score's denominator.
		need AS MATERIALIZED (SELECT ta AS t, sa AS s, sb AS s2 FROM pair UNION SELECT tb, sb, sa FROM pair),
		cnt AS MATERIALIZED (
			SELECT n.t, n.s, n.s2, count(DISTINCT p.media_id) AS c FROM need n
			CROSS JOIN post_tag pt ON pt.tag_id = n.t JOIN post p ON p.id = pt.post_id AND p.source_id = n.s
			WHERE EXISTS (SELECT 1 FROM post q WHERE q.media_id = p.media_id AND q.source_id = n.s2)
			GROUP BY n.t, n.s, n.s2
		)
		SELECT ta_.name AS a, tb_.name AS b, shared, ms,
			(SELECT c FROM cnt WHERE t = ta AND s = sa AND s2 = sb) AS na,
			(SELECT c FROM cnt WHERE t = tb AND s = sb AND s2 = sa) AS nb
		FROM pair JOIN tag ta_ ON ta_.id = ta JOIN tag tb_ ON tb_.id = tb
		WHERE ta_.type = tb_.type AND ta_.type <> 'meta'`);
	writeFileSync(ALIAS_PAIRS_PATH, JSON.stringify(rows));
}

/** Admin page: saved pairs, filtered by today's aliases and rejections. Empty until the worker's first run. */
export function aliasSuggestions(): Suggestion[] {
	const rows: Pair[] = existsSync(ALIAS_PAIRS_PATH) ? JSON.parse(readFileSync(ALIAS_PAIRS_PATH, 'utf8')) : [];
	const rejected = new Set(db.select().from(schema.tagAliasReject).all().map((r) => `${r.a} ${r.b}`));
	const best = new Map<string, Suggestion & { score: number }>();
	for (const r of rows) {
		const score = r.shared / Math.min(r.na, r.nb);
		const [a, b] = [r.a, r.b].sort();
		const key = `${a} ${b}`;
		if (score < MIN_SCORE || rejected.has(key) || withAliases([a]).includes(b)) continue;
		if ((best.get(key)?.score ?? 0) >= score) continue;
		best.set(key, { a, b, aCount: 0, bCount: 0, shared: r.shared, samples: r.ms.split(',').slice(0, 4).map(Number), score });
	}
	const counts = new Map(
		db.select({ name: schema.tag.name, n: schema.tag.mediaCount }).from(schema.tag)
			.where(inArray(schema.tag.name, [...best.values()].flatMap((s) => [s.a, s.b]))).all().map((t) => [t.name, t.n])
	);
	return [...best.values()]
		.map(({ score: _, ...s }) => ({ ...s, aCount: counts.get(s.a) ?? 0, bCount: counts.get(s.b) ?? 0 }))
		.sort((x, y) => y.shared - x.shared);
}

export function rejectSuggestion(x: string, y: string) {
	const [a, b] = [normTag(x), normTag(y)].sort();
	db.insert(schema.tagAliasReject).values({ a, b }).onConflictDoNothing().run();
}
