import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { BLACKLIST_COOKIE, parseBlacklist } from '#lib/query.ts';
import { db, schema } from '#lib/server/db/index.ts';
import { can } from '#lib/server/perms.ts';
import { setItems } from '#lib/server/sets.ts';
import { ADAPTERS } from '#lib/server/sources/index.ts';

const { imageSet, setSource, source } = schema;

export const load = ({ params, locals, cookies }) => {
	const set = db.select().from(imageSet).where(eq(imageSet.id, Number(params.id) || 0)).get();
	if (!set) error(404, 'Not found');
	const items = setItems(set.id, can(locals, 'media.unsafe'), parseBlacklist(cookies.get(BLACKLIST_COOKIE)));
	// Same 404 as for a set that does not exist, so hidden sets do not show.
	if (!items.some((i) => i.state === 'ok')) error(404, 'Not found');
	const pools = db.select({ ss: setSource, src: source }).from(setSource).innerJoin(source, eq(source.id, setSource.sourceId))
		.where(eq(setSource.setId, set.id)).all()
		.map(({ ss, src }) => ({ site: src.name, title: ss.title, url: ADAPTERS[src.kind].poolUrl?.(src, ss.sourceSetId) }));
	return { set, pools, items, canFetch: can(locals, 'admin.subscriptions') };
};

export const actions = {
	// Only flags the set; the worker downloads the pages (the web app never calls sites).
	fetch: ({ params, locals }) => {
		if (!can(locals, 'admin.subscriptions')) error(403, 'Forbidden');
		db.update(imageSet).set({ fetchMissing: true }).where(eq(imageSet.id, Number(params.id) || 0)).run();
	}
};
