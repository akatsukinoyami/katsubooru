import { error, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db, schema } from '#lib/server/db/index.ts';
import { can, need } from '#lib/server/perms.ts';
import { setItems, unmakeSet } from '#lib/server/sets.ts';
import { ADAPTERS } from '#lib/server/sources/index.ts';
import { msg } from '#lib/i18n.ts';

const { imageSet, setSource, source } = schema;

export const load = ({ params, locals }) => {
	const set = db.select().from(imageSet).where(eq(imageSet.id, Number(params.id) || 0)).get();
	if (!set) error(404, 'Not found');
	const items = setItems(set.id, can(locals, 'media.unsafe'), locals.blacklist);
	// Same 404 as for a set that does not exist, so hidden sets do not show.
	if (!items.some((i) => i.state === 'ok')) error(404, 'Not found');
	const pools = db.select({ ss: setSource, src: source }).from(setSource).innerJoin(source, eq(source.id, setSource.sourceId))
		.where(eq(setSource.setId, set.id)).all()
		// Negative id = made by hand from variants (makeSet): no site page.
		.map(({ ss, src }) => ss.sourceSetId < 0
			? { site: msg('by hand'), title: ss.title, url: undefined, handMade: true }
			: { site: src.name, title: ss.title, url: ADAPTERS[src.kind].poolUrl?.(src, ss.sourceSetId), handMade: false });
	return { title: set.title, set, pools, items, canFetch: can(locals, 'sets.edit') };
};

export const actions = {
	// Only flags the set; the worker downloads the pages (the web app never calls sites).
	fetch: ({ params, locals }) => {
		need(locals, 'sets.edit');
		db.update(imageSet).set({ fetchMissing: true }).where(eq(imageSet.id, Number(params.id) || 0)).run();
	},
	// Undo "make a set": the pictures become variants again.
	unmake: ({ params, locals }) => {
		need(locals, 'sets.edit');
		const id = Number(params.id) || 0;
		unmakeSet(id);
		redirect(303, db.select().from(imageSet).where(eq(imageSet.id, id)).get() ? `/sets/${id}` : '/sets');
	}
};
