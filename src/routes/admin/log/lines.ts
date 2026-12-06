import { and, desc, eq, gt } from 'drizzle-orm';
import { db, schema } from '#lib/server/db/index.ts';

const { log } = schema;

/** Newest first, the last 500 (after = only lines newer than this id). */
export const logLines = (errors: boolean, after: number) =>
	db.select().from(log).where(and(errors ? eq(log.level, 'error') : undefined, gt(log.id, after))).orderBy(desc(log.id)).limit(500).all();
