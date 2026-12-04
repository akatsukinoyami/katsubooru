import { fail } from '@sveltejs/kit';
import { eq, sql } from 'drizzle-orm';
import { normTag } from '#lib/query.ts';
import { db, schema } from '#lib/server/db/index.ts';
import { TOO_MANY_TAGS } from '#lib/server/sources/types.ts';

const { subscription, subState } = schema;

export const load = () => ({
	subscriptions: db.select().from(subscription).orderBy(subscription.query).all(),
	states: db.all<{ subscriptionId: number; source: string; maxSeenId: number; lastCheckAt: number | null; lastError: string | null }>(sql`
		SELECT ss.subscription_id AS subscriptionId, s.name AS source, ss.max_seen_id AS maxSeenId,
			ss.last_check_at AS lastCheckAt, ss.last_error AS lastError
		FROM sub_state ss JOIN source s ON s.id = ss.source_id ORDER BY s.name`)
		.map((s) => ({ ...s, skipped: !!s.lastError?.startsWith(TOO_MANY_TAGS) })),
	// db.get on raw SQL returns a value array, so take the first row of db.all.
	totals: db.all<{ media: number; posts: number; tags: number }>(sql`
		SELECT (SELECT count(*) FROM media) AS media, (SELECT count(*) FROM post) AS posts, (SELECT count(*) FROM tag) AS tags`)[0]
});

const idOf = async (request: Request) => Number((await request.formData()).get('id'));

export const actions = {
	add: async ({ request }) => {
		const query = String((await request.formData()).get('query') ?? '').split(/\s+/).map(normTag).filter(Boolean).join(' ');
		if (!query) return fail(400, { error: 'Empty query' });
		db.insert(subscription).values({ query }).onConflictDoNothing().run();
	},
	toggle: async ({ request }) => {
		const id = await idOf(request);
		db.update(subscription).set({ enabled: sql`NOT enabled` }).where(eq(subscription.id, id)).run();
	},
	remove: async ({ request }) => {
		db.delete(subscription).where(eq(subscription.id, await idOf(request))).run();
	},
	// The worker picks rows with last_check_at = NULL on its next loop (within a minute).
	checkNow: async ({ request }) => {
		db.update(subState).set({ lastCheckAt: null, lastError: null }).where(eq(subState.subscriptionId, await idOf(request))).run();
	}
};
