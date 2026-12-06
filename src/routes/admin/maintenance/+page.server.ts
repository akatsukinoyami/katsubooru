import { eq, inArray, isNull, sql } from 'drizzle-orm';
import { db, schema } from '#lib/server/db/index.ts';
import { deleteMedia, scan } from '#lib/server/maintenance.ts';
import { TAGGER_URL } from '#lib/server/config.ts';
import { msg } from '#lib/i18n.ts';

export const load = async () => ({
	title: msg('Maintenance'),
	files: scan(), // not awaited: the page shows at once, the file check arrives when done
	queued: await db.$count(schema.media, eq(schema.media.needsRepair, true)),
	tagger: !!TAGGER_URL,
	untagged: await db.$count(schema.media, isNull(schema.media.taggedWith)),
	tagFailed: await db.$count(schema.media, eq(schema.media.taggedWith, ''))
});

export const actions = {
	deleteMissing: async () => ({ done: msg('Records without a file deleted: {n}.'), vars: { n: deleteMedia((await scan()).missing) } }),
	deleteOrphans: async () => ({ done: msg('Records without a post deleted: {n}.'), vars: { n: deleteMedia((await scan()).orphans) } }),
	// The admin page never calls the sites. The worker downloads within a minute.
	queueRepair: async () => {
		const ids = (await scan()).repairable;
		if (ids.length) db.update(schema.media).set({ needsRepair: true }).where(inArray(schema.media.id, ids)).run();
		return { done: msg('Files queued: {n}. The worker downloads them within a minute.'), vars: { n: ids.length } };
	},
	// Files the model could not read (missing, broken). Useful after a repair.
	retagFailed: async () => {
		const failed = eq(schema.media.taggedWith, '');
		const n = await db.$count(schema.media, failed);
		db.update(schema.media).set({ taggedWith: null }).where(failed).run();
		return { done: msg('Media queued: {n}. The worker tries them again in the background.'), vars: { n } };
	},
	// Old model tags stay until the worker replaces them, so search keeps working meanwhile.
	retag: () => {
		db.update(schema.media).set({ taggedWith: null }).where(sql`1`).run();
		return { done: msg('Queued all media. The worker tags them again in the background.') };
	}
};
