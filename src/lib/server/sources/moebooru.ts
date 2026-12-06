import type { Rating } from '../db/schema';
import { needJson, politeFetch } from './http';
import { msg } from '#lib/i18n.ts';
import type { Adapter, SiteMeta, SitePool, SitePost, SourceRow } from './types';

// Moebooru: yande.re, konachan.com (konachan.net = safe-only copy). See docs/sources/moebooru.md.
type MoePost = {
	id: number;
	md5?: string;
	file_url?: string;
	file_ext?: string;
	file_size: number;
	width: number;
	height: number;
	rating: 's' | 'q' | 'e';
	score: number;
	source: string;
	created_at: number; // unix seconds
	parent_id: number | null;
	tags: string;
	last_noted_at: number; // 0 = no notes
};

// api_version=2&include_tags=1 gives { name: type } next to the posts.
// circle = the group of an artist (Danbooru keeps those as artist tags). faults = scan problems.
const TAG_TYPES: Record<string, string> = {
	general: 'general', artist: 'artist', copyright: 'copyright', character: 'character', circle: 'artist', faults: 'meta'
};

// Their `s` is "safe": nothing sexual, same as our general.
const RATINGS: Record<MoePost['rating'], Rating> = { s: 'g', q: 'q', e: 'e' };

export function mapMoebooru(p: MoePost, types: Record<string, string>): SitePost | null {
	// Deleted posts come without file_url.
	if (!p.file_url || !p.md5) return null;
	return {
		id: p.id,
		md5: p.md5,
		fileUrl: p.file_url,
		ext: p.file_ext ?? p.file_url.split('.').pop()!.toLowerCase(),
		width: p.width,
		height: p.height,
		size: p.file_size,
		rating: RATINGS[p.rating] ?? 'e',
		score: p.score,
		artistUrl: p.source || null,
		postedAt: p.created_at ? new Date(p.created_at * 1000) : null,
		parentId: p.parent_id,
		tags: p.tags.split(' ').filter(Boolean).map((name) => ({ name, type: TAG_TYPES[types[name]] ?? 'general' }))
	};
}

type V2 = { posts: MoePost[]; tags?: Record<string, string>; pool_posts?: { pool_id: number }[] };

async function get<T>(src: SourceRow, path: string, params: Record<string, string>) {
	const url = new URL(path, src.baseUrl);
	url.search = new URLSearchParams(params).toString();
	return await needJson<T>(await politeFetch(src.id, moebooru.minIntervalMs, url));
}

// No rate limit is published. 1 req/s, same as the other sites.
export const moebooru: Adapter = {
	minIntervalMs: 1000,
	// Their `s` (safe) is our general. They have no sensitive.
	ratingWords: { g: 's' },
	// Reads need no account. Login uses a salted password hash, not an API key: we do not support it.
	apiUserLabel: msg('Not used (leave empty)'),
	headers: () => ({}),
	postUrl: (src, id) => new URL(`/post/show/${id}`, src.baseUrl).href,
	idsQueries: (ids) => [`id:${ids.join(',')}`],
	poolUrl: (src, id) => new URL(`/pool/show/${id}`, src.baseUrl).href,
	async pools(src, postIds) {
		// The posts tell their pools; then one request per pool for its pages in order.
		const v2 = await get<V2>(src, '/post.json', {
			// konachan.com's Cloudflare blocks limit=1000 (403 page). One row per id is enough.
			tags: `id:${postIds.join(',')}`, limit: String(postIds.length), api_version: '2', include_pools: '1'
		});
		const pools: SitePool[] = [];
		for (const id of new Set((v2.pool_posts ?? []).map((pp) => pp.pool_id))) {
			const p = await get<{ id: number; name: string; posts: { id: number }[] }>(src, '/pool/show.json', { id: String(id) });
			pools.push({ id: p.id, title: p.name.replaceAll('_', ' '), postIds: p.posts.map((x) => x.id) });
		}
		return pools;
	},
	async fetchAfter(src, query, afterId) {
		const v2 = await get<V2>(src, '/post.json', {
			// Two id: tags = only the last one counts. So no `id:>0`, or `id:1,2` (idsQueries) is lost.
			tags: `${query}${afterId ? ` id:>${afterId}` : ''} order:id`, limit: '100', api_version: '2', include_tags: '1'
		});
		const posts: SitePost[] = [];
		for (const r of v2.posts) {
			const p = mapMoebooru(r, v2.tags ?? {});
			if (!p) continue;
			// Notes: one request per post, only for posts that have them. No commentary on these sites.
			let notes: SiteMeta['notes'] = [];
			if (r.last_noted_at) {
				const raw = await get<{ x: number; y: number; width: number; height: number; body: string; is_active: boolean }[]>(
					src, '/note.json', { post_id: String(r.id) });
				notes = raw.filter((n) => n.is_active).map(({ x, y, width, height, body }) => ({ x, y, width, height, body }));
			}
			p.meta = { commentary: null, notes };
			posts.push(p);
		}
		return { posts, lastId: v2.posts.reduce((m, p) => Math.max(m, p.id), afterId) };
	}
};
