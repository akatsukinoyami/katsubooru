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
