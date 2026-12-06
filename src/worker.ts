// Background worker: checks every subscription on every enabled source, downloads new posts.
// Run: bun src/worker.ts
import { and, desc, eq, sql } from 'drizzle-orm';
import { existsSync } from 'node:fs';
import { format } from 'node:util';
import { ALIAS_PAIRS_PATH, CHECK_INTERVAL_HOURS, TAGGER_URL, WORKER_PORT } from './lib/server/config';
import { db, schema } from './lib/server/db';
import { ingest, lastPostId, mediaSince, recountTagsInParts } from './lib/server/ingest';
import { backfillMeta, repairQueued } from './lib/server/maintenance';
import { fetchMissingPages, hashMedia, markVariants, syncPools } from './lib/server/sets';
import { ADAPTERS } from './lib/server/sources';
import { HttpError } from './lib/server/sources/http';
import { ratingFilter, siteRatings } from './lib/rating';
import { siteTags } from './lib/server/aliases';
import { tagMedia } from './lib/server/tagger';

const { source, subscription, subState, log } = schema;
// The worker can wait longer for the web app's write lock than the web app may (db/index.ts).
db.$client.run('PRAGMA busy_timeout = 30000');
const LOOP_MS = 60_000;
const LOG_KEEP = 5000;

// Everything the worker prints also goes to the `log` table, for the admin log page.
for (const [fn, level] of [['log', 'info'], ['warn', 'info'], ['error', 'error']] as const) {
	const print = console[fn];
	console[fn] = (...args: unknown[]) => {
		print(...args);
		try { db.insert(log).values({ level, text: format(...args) }).run(); } catch { /* the log must never stop the worker */ }
	};
}

// What each loop does now, for the admin log page (workerStatus.ts). Answered from another thread (statusThread.ts),
// so it still answers while long work holds this thread; the beat shows for how long.
const started = Date.now();
const beat = new SharedArrayBuffer(4);
const status = new Worker(new URL('./statusThread.ts', import.meta.url));
status.postMessage({ init: true, beat, started, port: WORKER_PORT });
setInterval(() => Atomics.store(new Int32Array(beat), 0, Math.floor((Date.now() - started) / 1000)), 1000);
const doing = (name: string, what: string | null) => status.postMessage({ name, doing: what, since: Date.now() });

/** Make sure every (enabled subscription, enabled source) pair has a state row. */
function ensureStates() {
	db.run(sql`
		INSERT OR IGNORE INTO sub_state (subscription_id, source_id)
		SELECT s.id, src.id FROM subscription s, source src WHERE s.enabled = 1 AND src.enabled = 1
	`);
}

/** Every enabled (subscription, source) pair, due or not. */
function enabledChecks() {
	return db
		.select({ sub: subscription, src: source, state: subState })
		.from(subState)
		.innerJoin(subscription, eq(subscription.id, subState.subscriptionId))
		.innerJoin(source, eq(source.id, subState.sourceId))
		.where(
			and(
				eq(subscription.enabled, true),
				eq(source.enabled, true),
				eq(subState.enabled, true)
			)
		)
		// More stars = downloaded first.
		.orderBy(desc(subscription.stars), subscription.id)
		.all();
}

const INTERVAL_MS = CHECK_INTERVAL_HOURS * 3600_000;
const isDue = (c: Check) => !c.state.lastCheckAt || c.state.lastCheckAt.getTime() < Date.now() - INTERVAL_MS;
type Check = ReturnType<typeof enabledChecks>[number];

async function check({ sub, src, state }: Check) {
	const where = and(eq(subState.subscriptionId, sub.id), eq(subState.sourceId, src.id));
	let after = state.maxSeenId;
	const stats = { new: 0, linked: 0, known: 0, skipped: 0 };
	const adapter = ADAPTERS[src.kind];
	const query = siteTags(src.id, siteRatings(sub.query, adapter.ratingWords ?? {}));
	const allowed = ratingFilter(sub.query);
	const key = `subscriptions: ${src.name}`;
	console.log(`[${src.name}] "${sub.query}": checking posts after id ${after}`);
	try {
		for (;;) {
			doing(key, `"${sub.query}": posts after id ${after}`);
			const { posts, lastId } = await adapter.fetchAfter(src, query, after);
			if (lastId === after) break;
			// Oldest first, so a crash never skips a post.
			for (const p of posts.sort((a, b) => a.id - b.id)) stats[allowed(p.rating) ? await ingest(src, p) : 'skipped']++;
			after = lastId;
			if (posts.length) console.log(`[${src.name}] "${sub.query}": page done, ${JSON.stringify(stats)}`);
			db.update(subState).set({ maxSeenId: after }).where(where).run();
		}
		db.update(subState).set({ lastCheckAt: new Date(), lastError: null }).where(where).run();
	} catch (e) {
		// Progress so far is saved; next loop starts from maxSeenId. Wait a full interval before retry.
		// 422 = the site refuses this query (e.g. Danbooru: too many tags for the account level).
		// Asking again gives the same answer, so turn this site off for the subscription. Admin shows why.
		const refused = e instanceof HttpError && e.status === 422;
		const msg = e instanceof Error ? e.message : String(e);
		db.update(subState).set({ lastCheckAt: new Date(), lastError: msg, ...(refused && { enabled: false }) }).where(where).run();
		console.error(`[${src.name}] "${sub.query}":`, e);
	}
	console.log(`[${src.name}] "${sub.query}": ${JSON.stringify(stats)}, max id ${after}`);
	doing(key, null);
}

// Alias pairs and subscription sizes, in another thread (heavyThread.ts). One job at a time: only the subscriptions loop asks.
const heavy = new Worker(new URL('./heavyThread.ts', import.meta.url));
type HeavyDone = { aliasMs: number; sizesMs: number; subs: number; error?: string };
const runHeavy = (job: { aliasPairs: boolean; allSizes: boolean }) => new Promise<HeavyDone>((ok, fail) => {
	heavy.onmessage = ({ data }: MessageEvent<HeavyDone>) => (data.error ? fail(new Error(data.error)) : ok(data));
	heavy.postMessage(job);
});

/**
 * Runs step every LOOP_MS after it ends. Loops run at the same time: while one waits for a site or the tagger,
 * the others go on. Requests to one site still keep its pace (politeFetch).
 */
const loop = (name: string, step: () => unknown) => (async () => {
	for (;;) {
		try {
			doing(name, 'working');
			await step();
		} catch (e) {
			console.error(`${name}:`, e);
		}
		doing(name, 'sleeping');
		await Bun.sleep(LOOP_MS);
	}
})();

console.log(`worker started, check interval ${CHECK_INTERVAL_HOURS} h`);
if (TAGGER_URL) loop('tagger', () => tagMedia((what) => doing('tagger', what)));
else console.log('tagger: off, TAGGER_URL is empty');
// Admin requests (download again, missing set pages) need not wait for long subscription checks.
loop('repair & sets', async () => {
	const steps = { repairQueued, backfillMeta, hashMedia, syncPools, markVariants, fetchMissingPages };
	for (const [what, step] of Object.entries(steps)) {
		doing('repair & sets', what);
		await step();
	}
});
// True after the "nothing to do" line, so an idle worker writes it once, not every minute.
let idleSaid = false;
await loop('subscriptions', async () => {
	ensureStates();
	const all = enabledChecks();
	const due = all.filter(isDue);
	if (due.length) {
		idleSaid = false;
		console.log(`subscriptions: ${due.length} checks due`);
	} else if (!idleSaid) {
		idleSaid = true;
		// "in 5 h 20 min", not a clock time: the container clock is UTC, the reader's is not.
		const min = Math.ceil((Math.min(...all.map((c) => c.state.lastCheckAt!.getTime())) + INTERVAL_MS - Date.now()) / 60_000);
		console.log(all.length ? `subscriptions: all checked, next check in ${Math.floor(min / 60)} h ${min % 60} min` : 'subscriptions: nothing to check');
	}
	const since = lastPostId();
	// Sites at the same time, one after another inside a site (each site keeps its own request pace).
	await Promise.all([...Map.groupBy(due, (c) => c.src.id).values()].map(async (checks) => {
		for (const c of checks) await check(c);
	}));
	doing('subscriptions', 'tag counts');
	if (due.length) await recountTagsInParts(mediaSince(since));
	doing('subscriptions', 'alias pairs and sizes (other thread)');
	const h = await runHeavy({ aliasPairs: due.length > 0 || !existsSync(ALIAS_PAIRS_PATH), allSizes: due.length > 0 });
	if (h.aliasMs + h.sizesMs > 10_000) console.log(`subscriptions: alias pairs ${Math.round(h.aliasMs / 1000)} s, sizes of ${h.subs} subscriptions ${Math.round(h.sizesMs / 1000)} s`);
	db.run(sql`DELETE FROM log WHERE id <= (SELECT max(id) FROM log) - ${LOG_KEEP}`);
});
