import { inArray } from 'drizzle-orm';
import { db, schema } from '#lib/server/db/index.ts';
import { deleteMedia, scan } from '#lib/server/maintenance.ts';

export const load = () => scan();

export const actions = {
	deleteMissing: () => ({ done: `Deleted ${deleteMedia(scan().missing)} records without a file.` }),
	deleteOrphans: () => ({ done: `Deleted ${deleteMedia(scan().orphans)} records without a post.` }),
	// The admin page never calls the sites. The worker downloads within a minute.
	queueRepair: () => {
		const ids = scan().repairable;
		if (ids.length) db.update(schema.media).set({ needsRepair: true }).where(inArray(schema.media.id, ids)).run();
		return { done: `Queued ${ids.length} files. The worker downloads them within a minute.` };
	}
};
