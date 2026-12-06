import { fail } from '@sveltejs/kit';
import { and, desc, eq, sql } from 'drizzle-orm';
import { covers, normTag, parseQuery } from '#lib/query.ts';
import { db, schema } from '#lib/server/db/index.ts';
import { need } from '#lib/server/perms.ts';
import { msg } from '#lib/i18n.ts';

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
		title: msg('Admin'),
		sort,
		subscriptions: db.select().from(subscription).orderBy(...SORTS[sort]).all(),
	states: db.all<{ subscriptionId: number; sourceId: number; source: string; maxSeenId: number; lastCheckAt: number | null; lastError: string | null; enabled: number }>(sql`
		SELECT ss.subscription_id AS subscriptionId, ss.source_id AS sourceId, s.name AS source, ss.enabled, ss.max_seen_id AS maxSeenId,
			ss.last_check_at AS lastCheckAt, ss.last_error AS lastError
		FROM sub_state ss JOIN source s ON s.id = ss.source_id ORDER BY s.name`),
	// db.get on raw SQL returns a value array, so take the first row of db.all.
	totals: db.all<{ media: number; posts: number; tags: number; bytes: number }>(sql`
		SELECT (SELECT count(*) FROM media) AS media, (SELECT coalesce(sum(size), 0) FROM media) AS bytes, (SELECT count(*) FROM post) AS posts, (SELECT count(*) FROM tag) AS tags`)[0]
	};
};

const idOf = async (request: Request) => Number((await request.formData()).get('id'));

const queryOf = (f: FormData) => String(f.get('query') ?? '').split(/\s+/).map(normTag).filter(Boolean).join(' ');

/**
 * Error text when `query` repeats a subscription or an on one already finds all its posts.
 * Else the subscriptions it makes pointless (they find nothing new), for a warning.
 */
function overlap(query: string, selfId = 0) {
	const q = parseQuery(query);
	const others = db.select().from(subscription).where(sql`${subscription.id} != ${selfId}`).all().map((s) => ({ ...s, p: parseQuery(s.query) }));
	const same = others.find((o) => covers(o.p, q) && covers(q, o.p));
	if (same) return { error: msg('"{query}" is the same as the subscription "{other}"'), vars: { query, other: same.query } };
	const wider = others.find((o) => o.enabled && covers(o.p, q));
	if (wider) return { error: msg('"{other}" already finds every post of "{query}"'), vars: { query, other: wider.query } };
	const narrower = others.filter((o) => covers(q, o.p)).map((o) => `"${o.query}"`);
	return narrower.length ? { warning: msg('"{query}" also finds every post of {others}. You can delete them.'), vars: { query, others: narrower.join(', ') } } : {};
}

export const actions = {
	add: async ({ request }) => {
		const query = queryOf(await request.formData());
		if (!query) return fail(400, { error: msg('Empty query') });
		const o = overlap(query);
		if (o.error) return fail(400, o);
		db.insert(subscription).values({ query }).run();
		return o;
	},
	// New query = new results: every site starts again from id 0. Known posts are not downloaded again.
	// Sites that refused the old query get a new try; sites turned off by hand stay off.
	edit: async ({ request }) => {
		const f = await request.formData();
		const id = Number(f.get('id'));
		const query = queryOf(f);
		if (!query) return fail(400, { error: msg('Empty query') });
		const o = overlap(query, id);
		if (o.error) return fail(400, o);
		db.transaction((tx) => {
			tx.update(subscription).set({ query, bytes: null }).where(eq(subscription.id, id)).run();
			tx.update(subState).set({ maxSeenId: 0, lastCheckAt: null, enabled: sql`enabled OR last_error IS NOT NULL`, lastError: null })
				.where(eq(subState.subscriptionId, id)).run();
		}, { behavior: 'immediate' });
		return o;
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
	checkNow: async ({ request, locals }) => {
		need(locals, 'subs.check');
		db.update(subState).set({ lastCheckAt: null }).where(eq(subState.subscriptionId, await idOf(request))).run();
	}
};
