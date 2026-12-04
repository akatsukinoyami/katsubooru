import { fail } from '@sveltejs/kit';
import { and, desc, eq, sql } from 'drizzle-orm';
import { normTag } from '#lib/query.ts';
import { db, schema } from '#lib/server/db/index.ts';

const { subscription, subState } = schema;

const SORTS = {
	name: [subscription.query],
	date: [desc(subscription.createdAt)],
	stars: [desc(subscription.stars), subscription.query]
};

type Sort = keyof typeof SORTS;

export const load = ({ url }) => {
	const p = url.searchParams.get('sort');
	const sort: Sort = p === 'date' || p === 'stars' ? p : 'name';
	return {
		sort,
		subscriptions: db.select().from(subscription).orderBy(...SORTS[sort]).all(),
	states: db.all<{ subscriptionId: number; sourceId: number; source: string; maxSeenId: number; lastCheckAt: number | null; lastError: string | null; enabled: number }>(sql`
		SELECT ss.subscription_id AS subscriptionId, ss.source_id AS sourceId, s.name AS source, ss.enabled, ss.max_seen_id AS maxSeenId,
			ss.last_check_at AS lastCheckAt, ss.last_error AS lastError
		FROM sub_state ss JOIN source s ON s.id = ss.source_id ORDER BY s.name`),
	// db.get on raw SQL returns a value array, so take the first row of db.all.
	totals: db.all<{ media: number; posts: number; tags: number }>(sql`
		SELECT (SELECT count(*) FROM media) AS media, (SELECT count(*) FROM post) AS posts, (SELECT count(*) FROM tag) AS tags`)[0]
	};
};

const idOf = async (request: Request) => Number((await request.formData()).get('id'));

const queryOf = (f: FormData) => String(f.get('query') ?? '').split(/\s+/).map(normTag).filter(Boolean).join(' ');

export const actions = {
	add: async ({ request }) => {
		const query = queryOf(await request.formData());
		if (!query) return fail(400, { error: 'Empty query' });
		db.insert(subscription).values({ query }).onConflictDoNothing().run();
	},
	// New query = new results: every site starts again from id 0. Known posts are not downloaded again.
	// Sites that refused the old query get a new try; sites turned off by hand stay off.
	edit: async ({ request }) => {
		const f = await request.formData();
		const id = Number(f.get('id'));
		const query = queryOf(f);
		if (!query) return fail(400, { error: 'Empty query' });
		if (db.select().from(subscription).where(and(eq(subscription.query, query), sql`${subscription.id} != ${id}`)).get())
			return fail(400, { error: `"${query}" is already a subscription` });
		db.transaction((tx) => {
			tx.update(subscription).set({ query }).where(eq(subscription.id, id)).run();
			tx.update(subState).set({ maxSeenId: 0, lastCheckAt: null, enabled: sql`enabled OR last_error IS NOT NULL`, lastError: null })
				.where(eq(subState.subscriptionId, id)).run();
		});
	},
	// Same star again = clear it.
	stars: async ({ request }) => {
		const f = await request.formData();
		const n = Math.max(0, Math.min(5, Number(f.get('stars')) || 0));
		db.update(subscription).set({ stars: sql`CASE WHEN stars = ${n} THEN 0 ELSE ${n} END` }).where(eq(subscription.id, Number(f.get('id')))).run();
	},
	toggle: async ({ request }) => {
		const id = await idOf(request);
		db.update(subscription).set({ enabled: sql`NOT enabled` }).where(eq(subscription.id, id)).run();
	},
	remove: async ({ request }) => {
		db.delete(subscription).where(eq(subscription.id, await idOf(request))).run();
	},
	// One site on or off for one subscription. On again = check soon, old error cleared.
	toggleSource: async ({ request }) => {
		const f = await request.formData();
		const where = and(eq(subState.subscriptionId, Number(f.get('id'))), eq(subState.sourceId, Number(f.get('source'))));
		const on = f.get('on') === '1';
		db.update(subState).set(on ? { enabled: true, lastCheckAt: null, lastError: null } : { enabled: false, lastError: null }).where(where).run();
	},
	// The worker picks rows with last_check_at = NULL on its next loop (within a minute).
	checkNow: async ({ request }) => {
		db.update(subState).set({ lastCheckAt: null }).where(eq(subState.subscriptionId, await idOf(request))).run();
	}
};
