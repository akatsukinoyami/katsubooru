import type { Rating } from '../db/schema';
import { USER_AGENT } from '../config';
import { needJson, politeFetch } from './http';
import { unknownTags } from './tagTypes';
import { msg } from '#lib/i18n.ts';
import type { Adapter, SiteMeta, SitePool, SitePost, SourceRow } from './types';

// e621.net (and e926.net, its safe-only copy). See docs/sources/e621.md.
type E621Post = {
	id: number;
	created_at: string;
	files: {
		meta: { md5: string | null; ext: string; size: number };
		original: { width: number; height: number; url: string | null };
	};
	stats: { score: { total: number } };
	flags: { deleted: boolean };
	has: { notes: boolean };
	relationships: { parent_id: number | null };
	rating: 's' | 'q' | 'e';
	sources: string[];
	description: string;
	tags: string[];
};

// e621 tag category numbers. Our tag types have no species/lore/contributor: map to the closest.
const CATEGORIES: Record<number, string> = {
	0: 'general', 1: 'artist', 2: 'meta', 3: 'copyright', 4: 'character', 5: 'general', 6: 'general', 7: 'meta', 8: 'meta'
};

// Their `s` is "safe": nothing sexual, same as our general.
const RATINGS: Record<E621Post['rating'], Rating> = { s: 'g', q: 'q', e: 'e' };

const API_PAGE = 320; // the max for /posts.json
const isFile = (u: string) => /\.(jpe?g|png|gif|webp|mp4|webm)(\?|$)/i.test(u);

export function mapE621(p: E621Post, typeOf: (name: string) => string): SitePost | null {
	const { meta, original } = p.files;
	// No url = deleted, or hidden from guests (the site blacklist). swf: we cannot thumbnail flash.
	if (!original.url || !meta.md5 || p.flags.deleted || meta.ext === 'swf') return null;
	return {
		id: p.id,
		md5: meta.md5,
		fileUrl: original.url,
		ext: meta.ext,
		width: original.width,
		height: original.height,
		size: meta.size,
		rating: RATINGS[p.rating] ?? 'e',
		score: p.stats.score.total,
		// Sources often hold a direct image link next to the artwork page. Take the page.
		artistUrl: p.sources.find((s) => !isFile(s)) ?? p.sources[0] ?? null,
		postedAt: new Date(p.created_at),
		parentId: p.relationships.parent_id,
		tags: p.tags.map((name) => ({ name, type: typeOf(name) }))
	};
}

// Tag types do not come with posts. From our tag table, else looked up once per name.
const knownTypes = new Map<string, string>();

async function lookupTypes(src: SourceRow, names: string[]) {
	const todo = unknownTags(knownTypes, names);
	for (let i = 0; i < todo.length; i += 100) {
		const batch = todo.slice(i, i + 100);
		const url = new URL('/tags.json', src.baseUrl);
		url.searchParams.set('search[name]', batch.join(','));
		url.searchParams.set('limit', '100');
		const raw = await get<{ name: string; category: number }[] | { tags: [] }>(src, url);
		// No match at all comes back as {"tags":[]}, not [].
		for (const t of Array.isArray(raw) ? raw : []) knownTypes.set(t.name, CATEGORIES[t.category] ?? 'general');
		for (const n of batch) if (!knownTypes.has(n)) knownTypes.set(n, 'general');
	}
}

/** Notes of many posts in one request. */
async function fetchNotes(src: SourceRow, postIds: number[]) {
	const notes = new Map<number, SiteMeta['notes']>();
	if (!postIds.length) return notes;
	const url = new URL('/notes.json', src.baseUrl);
	url.searchParams.set('search[post_id]', postIds.join(','));
	url.searchParams.set('limit', '320'); // the max; more = HTTP 410
	for (let page = 1; ; page++) {
		url.searchParams.set('page', String(page));
		const raw = await get<{ post_id: number; x: number; y: number; width: number; height: number; body: string; is_active: boolean }[] | { notes: [] }>(src, url);
		const list = Array.isArray(raw) ? raw : [];
		for (const n of list) {
			if (!n.is_active) continue;
			if (!notes.has(n.post_id)) notes.set(n.post_id, []);
			notes.get(n.post_id)!.push({ x: n.x, y: n.y, width: n.width, height: n.height, body: n.body });
		}
		if (list.length < 320) break;
	}
	return notes;
}

async function get<T>(src: SourceRow, url: URL) {
	return await needJson<T>(await politeFetch(src.id, e621.minIntervalMs, url, e621.headers(src)));
}

// Site rule: max 2 req/s, and a User-Agent that names the project and the user.
export const e621: Adapter = {
	minIntervalMs: 1000,
	// Their `s` (safe) is our general. They have no sensitive.
	ratingWords: { g: 's' },
	apiUserLabel: msg('Username'),
	headers(src): Record<string, string> {
		if (!src.apiUser) return {};
		const ua = { 'User-Agent': `${USER_AGENT} (by ${src.apiUser} on e621)` };
		// Basic auth keeps the key out of URLs and logs.
		return src.apiKey ? { ...ua, Authorization: `Basic ${btoa(`${src.apiUser}:${src.apiKey}`)}` } : ua;
	},
	postUrl: (src, id) => new URL(`/posts/${id}`, src.baseUrl).href,
	idsQueries: (ids) => [`id:${ids.join(',')}`],
	poolUrl: (src, id) => new URL(`/pools/${id}`, src.baseUrl).href,
	async pools(src, postIds) {
		// The pool search has no "holds post" filter (it ignores post_ids_include_any). The posts list their pools.
		const posts = new URL('/posts.json', src.baseUrl);
		posts.searchParams.set('tags', `id:${postIds.join(',')}`);
		posts.searchParams.set('limit', String(API_PAGE));
		const got = await get<{ pools: number[] }[] | { posts: { pools: number[] }[] }>(src, posts);
		const ids = [...new Set((Array.isArray(got) ? got : got.posts).flatMap((p) => p.pools))];
		if (!ids.length) return [];
		const url = new URL('/pools.json', src.baseUrl);
		url.searchParams.set('search[id]', ids.join(','));
		// Only series (comics, page order), same as danbooru.ts.
		url.searchParams.set('search[category]', 'series');
		url.searchParams.set('limit', '320');
		const raw = await get<{ id: number; name: string; post_ids: number[] }[] | { pools: [] }>(src, url);
		return (Array.isArray(raw) ? raw : []).map((p): SitePool => ({ id: p.id, title: p.name.replaceAll('_', ' '), postIds: p.post_ids }));
	},
	async fetchAfter(src, query, afterId) {
		const url = new URL('/posts.json', src.baseUrl);
		url.searchParams.set('tags', query);
		url.searchParams.set('limit', String(API_PAGE));
		// page=aN: the posts right after id N.
		url.searchParams.set('page', `a${afterId}`);
		const raw = await get<E621Post[] | { posts: E621Post[] }>(src, url);
		const list = Array.isArray(raw) ? raw : raw.posts;
		await lookupTypes(src, list.flatMap((r) => r.tags));
		const posts = list.map((r) => mapE621(r, (n) => knownTypes.get(n) ?? 'general')).filter((p): p is SitePost => p !== null);
		const notes = await fetchNotes(src, list.filter((r) => r.has.notes).map((r) => r.id));
		for (const p of posts) {
			const d = list.find((r) => r.id === p.id)!.description;
			p.meta = { commentary: d ? { title: '', body: d, titleEn: '', bodyEn: '' } : null, notes: notes.get(p.id) ?? [] };
		}
		return { posts, lastId: list.reduce((m, p) => Math.max(m, p.id), afterId) };
	}
};
