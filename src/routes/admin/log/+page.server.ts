import { desc, eq } from 'drizzle-orm';
import { db, schema } from '#lib/server/db/index.ts';
import { msg } from '#lib/i18n.ts';

const { log } = schema;

export const load = ({ url }) => {
	const errors = url.searchParams.has('errors');
	return {
		title: msg('Log'),
		errors,
		lines: db.select().from(log).where(errors ? eq(log.level, 'error') : undefined).orderBy(desc(log.id)).limit(500).all()
	};
};
