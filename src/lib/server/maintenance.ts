import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { rmSync } from 'node:fs';
import { access } from 'node:fs/promises';
import { db, schema } from './db/index.ts';
import { fetchAndStore, mediaPath, recountTags, saveMeta, thumbPath } from './ingest.ts';
import { ADAPTERS } from './sources/index.ts';
import type { SitePost } from './sources/types.ts';

const { media, post, source } = schema;

/** Media whose file is gone from disk, and media no post points to (e.g. after a source was removed). */
export async function scan() {
	// Async and 64 at a time: over NFS each check is a network round trip, and a sync loop froze the web server.
	const rows = db.all<{ id: number; sha256: string; ext: string; posts: number }>(sql`
		SELECT m.id, m.sha256, m.ext, (SELECT count(*) FROM post p WHERE p.media_id = m.id) AS posts FROM media m`);
	const missing: typeof rows = [];
	for (let i = 0; i < rows.length; i += 64) {
		const part = rows.slice(i, i + 64);
		const there = await Promise.all(part.map((r) => access(mediaPath(r.sha256, r.ext)).then(() => true, () => false)));
		part.forEach((r, j) => there[j] || missing.push(r));
	}
	return {
		missing: missing.map((r) => r.id),
		repairable: missing.filter((r) => r.posts > 0).map((r) => r.id),
		orphans: rows.filter((r) => r.posts === 0).map((r) => r.id)
	};
}

/** Delete media rows (posts and post tags go by cascade), their files and thumbnails. */
export function deleteMedia(ids: number[]) {
	if (!ids.length) return 0;
	const rows = db.select({ sha256: media.sha256, ext: media.ext }).from(media).where(inArray(media.id, ids)).all();
	db.delete(media).where(inArray(media.id, ids)).run();
	for (const r of rows) {
		rmSync(mediaPath(r.sha256, r.ext), { force: true });
		rmSync(thumbPath(r.sha256), { force: true });
	}
	// shortcut: full recount (seconds at 100k+ media); fine for a rare admin delete, collect tag ids first if it gets frequent.
	recountTags();
	return rows.length;
}

/** Worker step: download files again for media flagged by admin. Uses the first post with this exact file on an enabled source. */
export async function repairQueued() {
	const todo = db.all<{ id: number; sha256: string; sourceId: number; sourcePostId: number }>(sql`
		SELECT m.id, m.sha256, p.source_id AS sourceId, p.source_post_id AS sourcePostId
		FROM media m JOIN post p ON p.media_id = m.id AND p.md5 = m.md5 JOIN source s ON s.id = p.source_id AND s.enabled = 1
		WHERE m.needs_repair = 1 GROUP BY m.id`);
	for (const t of todo) {
		try {
			const src = db.select().from(schema.source).where(eq(schema.source.id, t.sourceId)).get()!;
			const { posts } = await ADAPTERS[src.kind].fetchAfter(src, `id:${t.sourcePostId}`, t.sourcePostId - 1);
			const p = posts.find((x) => x.id === t.sourcePostId);
			if (!p) throw new Error(`post ${t.sourcePostId} is gone from ${src.name}`);
			const { sha256 } = await fetchAndStore(src, p);
			if (sha256 !== t.sha256) throw new Error(`site file changed (sha256 ${sha256})`);
			console.log(`repair: media ${t.id} ok`);
		} catch (e) {
			console.error(`repair: media ${t.id}:`, e);
		}
		// Cleared on error too, so a dead post does not retry forever. Admin can queue again.
		db.update(media).set({ needsRepair: false }).where(eq(media.id, t.id)).run();
	}
	return todo.length;
}

/** Read commentary and notes for posts saved before we stored them. One batch per source per call. */
export async function backfillMeta() {
	for (const src of db.select().from(source).where(eq(source.enabled, true)).all()) {
		const a = ADAPTERS[src.kind];
		if (!a.idsQueries) continue;
		const rows = db.select({ id: post.id, sid: post.sourcePostId }).from(post)
			.where(and(eq(post.sourceId, src.id), isNull(post.metaAt))).limit(100).all();
		if (!rows.length) continue;
		try {
			const bySid = new Map<number, SitePost>();
			for (const q of a.idsQueries(rows.map((r) => r.sid))) {
				for (const p of (await a.fetchAfter(src, q, 0)).posts) bySid.set(p.id, p);
			}
			db.transaction((tx) => {
				for (const r of rows) {
					const p = bySid.get(r.sid);
					if (p?.meta) saveMeta(tx, r.id, p.meta);
					// Deleted on the site: mark as read, so we do not ask again.
					else tx.update(post).set({ metaAt: new Date() }).where(eq(post.id, r.id)).run();
					if (p) tx.update(post).set({ artistUrl: p.artistUrl ?? undefined, parentId: p.parentId }).where(eq(post.id, r.id)).run();
				}
			}, { behavior: 'immediate' });
			console.log(`[${src.name}] meta backfill: ${rows.length} posts`);
		} catch (e) {
			console.error(`[${src.name}] meta backfill:`, e);
		}
	}
}
