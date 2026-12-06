// The worker's slow SQL (alias pairs, subscription sizes) runs here, in its own thread with its own DB connection.
// Minutes of it on a big DB then do not stop the tagger and the downloads in the main thread (worker.ts).
import { eq, isNull } from 'drizzle-orm';
import { db, schema } from './lib/server/db';
import { saveAliasPairs } from './lib/server/aliases';
import { querySize } from './lib/server/search';
import { parseQuery } from './lib/query';

declare const self: Worker;
db.$client.run('PRAGMA busy_timeout = 30000');
const { subscription } = schema;

/** Size of each subscription. all = after new downloads; else only the ones not counted yet (new or edited). */
function countSizes(all: boolean) {
	const subs = db.select({ id: subscription.id, query: subscription.query }).from(subscription)
		.where(all ? undefined : isNull(subscription.bytes)).all();
	for (const s of subs) db.update(subscription).set({ bytes: querySize(parseQuery(s.query)) }).where(eq(subscription.id, s.id)).run();
	return subs.length;
}

self.onmessage = ({ data: job }: MessageEvent<{ aliasPairs: boolean; allSizes: boolean }>) => {
	try {
		let t = Date.now();
		if (job.aliasPairs) saveAliasPairs();
		const aliasMs = Date.now() - t;
		t = Date.now();
		const subs = countSizes(job.allSizes);
		self.postMessage({ aliasMs, sizesMs: Date.now() - t, subs });
	} catch (e) {
		self.postMessage({ error: e instanceof Error ? e.message : String(e) });
	}
};
