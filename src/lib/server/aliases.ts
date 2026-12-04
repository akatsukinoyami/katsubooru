import { and, eq, inArray, sql } from 'drizzle-orm';
import { db, schema } from './db';
import { recountTags } from './ingest';

const { tag, tagAlias } = schema;

/**
 * Merge tag `fromId` into `intoId`: its posts move, it is deleted, and every site that used
 * its name gets an alias, so new posts and queries use `intoId`.
 */
export function mergeTags(fromId: number, intoId: number) {
	if (fromId === intoId) throw new Error('Cannot merge a tag into itself');
	const from = db.select().from(tag).where(eq(tag.id, fromId)).get();
	if (!from || !db.select({ id: tag.id }).from(tag).where(eq(tag.id, intoId)).get()) throw new Error('No such tag');
	db.transaction((tx) => {
		tx.run(sql`INSERT OR IGNORE INTO tag_alias (source_id, name, tag_id)
			SELECT DISTINCT p.source_id, ${from.name}, ${intoId} FROM post_tag pt JOIN post p ON p.id = pt.post_id WHERE pt.tag_id = ${fromId}`);
		tx.update(tagAlias).set({ tagId: intoId }).where(eq(tagAlias.tagId, fromId)).run();
		tx.run(sql`INSERT OR IGNORE INTO post_tag (post_id, tag_id) SELECT post_id, ${intoId} FROM post_tag WHERE tag_id = ${fromId}`);
		tx.delete(tag).where(eq(tag.id, fromId)).run(); // post_tag rows go by cascade
	});
	recountTags();
}

/** Site name → our tag id, for names that have an alias. This site's alias wins over another site's. */
export function aliasIds(sourceId: number, names: string[]) {
	const rows = db.select().from(tagAlias).where(inArray(tagAlias.name, names)).all();
	const ids = new Map<string, number>();
	for (const r of rows.sort((a, b) => Number(a.sourceId === sourceId) - Number(b.sourceId === sourceId))) ids.set(r.name, r.tagId);
	return ids;
}

/** Write our tag names in a query the way this site calls them. */
export function siteTags(sourceId: number, query: string) {
	return query.replace(/(^|[\s{~-])([^\s{}~:-][^\s{}~:]*)(?=$|[\s}])/g, (m, pre: string, name: string) => {
		// shortcut: if the site uses both names, only the alias name is asked. Fine while merges are rare.
		const row = db
			.select({ name: tagAlias.name })
			.from(tagAlias)
			.innerJoin(tag, eq(tag.id, tagAlias.tagId))
			.where(and(eq(tagAlias.sourceId, sourceId), eq(tag.name, name.toLowerCase())))
			.get();
		return row ? pre + row.name : m;
	});
}
