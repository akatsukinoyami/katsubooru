import { BLACKLIST_COOKIE, parseBlacklist } from '#lib/query.ts';
import { db, schema } from '#lib/server/db/index.ts';
import { can } from '#lib/server/perms.ts';
import { setItems } from '#lib/server/sets.ts';
import { desc } from 'drizzle-orm';

export const load = ({ locals, cookies }) => {
	const unsafe = can(locals, 'media.unsafe');
	const blacklist = parseBlacklist(cookies.get(BLACKLIST_COOKIE));
	// shortcut: pages read per set and no paging. Fine for hundreds of sets; page it in SQL when it gets slow.
	const sets = db.select().from(schema.imageSet).orderBy(desc(schema.imageSet.id)).all();
	return {
		sets: sets.map((s) => {
			const items = setItems(s.id, unsafe, blacklist);
			const cover = items.find((i) => i.state === 'ok')?.mediaId;
			return { id: s.id, title: s.title, cover, pages: items.length, missing: items.filter((i) => i.state === 'missing').length };
		// No page this viewer may see: do not show the set at all.
		}).filter((s) => s.cover)
	};
};
