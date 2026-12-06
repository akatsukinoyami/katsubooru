import { desc, eq } from 'drizzle-orm';
import { db, schema } from '#lib/server/db/index.ts';
import { msg } from '#lib/i18n.ts';
import { workerStatus } from '#lib/server/workerStatus.ts';

const { log } = schema;

export const load = async ({ url }) => {
	const errors = url.searchParams.has('errors');
	return {
		title: msg('Log'),
		errors,
		worker: await workerStatus(),
		lines: db.select().from(log).where(errors ? eq(log.level, 'error') : undefined).orderBy(desc(log.id)).limit(500).all()
	};
};
