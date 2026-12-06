import { eq, inArray, isNull, sql } from 'drizzle-orm';
import { db, schema } from '#lib/server/db/index.ts';
import { deleteMedia, scan } from '#lib/server/maintenance.ts';
import { TAGGER_URL } from '#lib/server/config.ts';

export const load = async () => ({
	title: 'Maintenance',
	...scan(),
	tagger: !!TAGGER_URL,
	untagged: await db.$count(schema.media, isNull(schema.media.taggedWith)),
	tagFailed: await db.$count(schema.media, eq(schema.media.taggedWith, ''))
});

export const actions = {
	deleteMissing: () => ({ done: `Deleted ${deleteMedia(scan().missing)} records without a file.` }),
	deleteOrphans: () => ({ done: `Deleted ${deleteMedia(scan().orphans)} records without a post.` }),
	// The admin page never calls the sites. The worker downloads within a minute.
	queueRepair: () => {
		const ids = scan().repairable;
		if (ids.length) db.update(schema.media).set({ needsRepair: true }).where(inArray(schema.media.id, ids)).run();
		return { done: `Queued ${ids.length} files. The worker downloads them within a minute.` };
	},
	// Files the model could not read (missing, broken). Useful after a repair.
	retagFailed: async () => {
		const failed = eq(schema.media.taggedWith, '');
		const n = await db.$count(schema.media, failed);
		db.update(schema.media).set({ taggedWith: null }).where(failed).run();
		return { done: `Queued ${n} media. The worker tries them again in the background.` };
	},
	// Old model tags stay until the worker replaces them, so search keeps working meanwhile.
	retag: () => {
		db.update(schema.media).set({ taggedWith: null }).where(sql`1`).run();
		return { done: 'Queued all media. The worker tags them again in the background.' };
	}
};
