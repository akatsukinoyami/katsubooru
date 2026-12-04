import { eq, inArray, or, sql } from 'drizzle-orm';
import { normTag } from '../query';
import { db, schema } from './db';

const { tagAlias } = schema;

const targetOf = (name: string) => db.select({ t: tagAlias.target }).from(tagAlias).where(eq(tagAlias.name, name)).get()?.t;

/** `name` becomes another name of `target`. Tags and posts are not touched. */
export function addAlias(rawName: string, rawTarget: string) {
	const name = normTag(rawName);
	const target = targetOf(normTag(rawTarget)) ?? normTag(rawTarget); // keep one level: point at the real target
	if (!name || !target || name === target) throw new Error('Pick two different tags');
	db.transaction((tx) => {
		tx.update(tagAlias).set({ target }).where(eq(tagAlias.target, name)).run(); // name's own aliases follow it
		tx.insert(tagAlias).values({ name, target }).onConflictDoUpdate({ target: tagAlias.name, set: { target } }).run();
	});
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

/**
 * Pairs of tags that look like two names of one thing: on the same pictures, tag A only on site X's post,
 * tag B only on site Y's post. Score = shared / the smaller count, both counted on pictures from X and Y.
 * Same tag type only, no meta (meta tags are site bookkeeping: `translated` vs `translation_request`).
 */
export function aliasSuggestions(): Suggestion[] {
	// shortcut: computed on each page load (18 ms on the current data). Store it from the worker if it gets slow.
	const rows = db.all<{ a: string; b: string; shared: number; na: number; nb: number; ms: string }>(sql`
		WITH x AS (
			SELECT p.media_id AS m, p.source_id AS s, pt.tag_id AS t FROM post p JOIN post_tag pt ON pt.post_id = p.id
			WHERE p.media_id IN (SELECT media_id FROM post GROUP BY media_id HAVING count(DISTINCT source_id) > 1)
		),
		pair AS (
			SELECT a.t AS ta, a.s AS sa, b.t AS tb, b.s AS sb, count(DISTINCT a.m) AS shared, group_concat(DISTINCT a.m) AS ms
			FROM x a JOIN x b ON b.m = a.m AND b.s > a.s AND b.t <> a.t
			WHERE NOT EXISTS (SELECT 1 FROM x WHERE m = a.m AND s = b.s AND t = a.t)
				AND NOT EXISTS (SELECT 1 FROM x WHERE m = b.m AND s = a.s AND t = b.t)
			GROUP BY ta, sa, tb, sb HAVING shared >= ${MIN_SHARED}
		)
		SELECT ta_.name AS a, tb_.name AS b, shared, ms,
			(SELECT count(DISTINCT m) FROM x WHERE t = ta AND s = sa AND m IN (SELECT m FROM x WHERE s = sb)) AS na,
			(SELECT count(DISTINCT m) FROM x WHERE t = tb AND s = sb AND m IN (SELECT m FROM x WHERE s = sa)) AS nb
		FROM pair JOIN tag ta_ ON ta_.id = ta JOIN tag tb_ ON tb_.id = tb
		WHERE ta_.type = tb_.type AND ta_.type <> 'meta'`);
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
