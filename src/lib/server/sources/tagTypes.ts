import { inArray } from 'drizzle-orm';
import { db, schema } from '../db';

/**
 * For sites that send tags without types. Fills `known` from our tag table first,
 * so a restart does not ask the site again. Returns the names the site must still be asked for.
 */
export function unknownTags(known: Map<string, string>, names: string[]) {
	const todo = [...new Set(names)].filter((n) => !known.has(n));
	for (let i = 0; i < todo.length; i += 500) {
		const rows = db.select({ name: schema.tag.name, type: schema.tag.type }).from(schema.tag)
			.where(inArray(schema.tag.name, todo.slice(i, i + 500))).all();
		for (const t of rows) known.set(t.name, t.type);
	}
	return todo.filter((n) => !known.has(n));
}
