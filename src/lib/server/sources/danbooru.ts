import type { Rating } from '../db/schema';
import { USER_AGENT } from '../config';
import { politeFetch } from './http';
import { TOO_MANY_TAGS, type Adapter, type SitePool, type SitePost, type SourceRow } from './types';

type DanbooruPost = {
	id: number;
	md5?: string;
	file_url?: string;
	file_ext: string;
	image_width: number;
	image_height: number;
	file_size: number;
	rating: Rating;
	score: number;
	source: string;
	created_at: string;
	parent_id?: number | null;
	tag_string_general: string;
	tag_string_artist: string;
	tag_string_character: string;
	tag_string_copyright: string;
	tag_string_meta: string;
	pixiv_id?: number | null;
	artist_commentary?: {
		original_title: string; original_description: string;
		translated_title: string; translated_description: string;
	} | null;
	notes?: { x: number; y: number; width: number; height: number; body: string; is_active: boolean }[];
};

// `only=` is needed to get commentary and notes in the same request.
const ONLY = 'id,md5,file_url,file_ext,image_width,image_height,file_size,rating,score,source,pixiv_id,created_at,parent_id,'
	+ 'tag_string_general,tag_string_artist,tag_string_character,tag_string_copyright,tag_string_meta,'
	+ 'artist_commentary,notes';

const TAG_FIELDS = ['general', 'artist', 'character', 'copyright', 'meta'] as const;

export function mapDanbooru(p: DanbooruPost): SitePost | null {
	// Banned or restricted posts come without file_url/md5.
	if (!p.file_url || !p.md5) return null;
	const c = p.artist_commentary;
	return {
		id: p.id,
		md5: p.md5,
		fileUrl: p.file_url,
		ext: p.file_ext,
		width: p.image_width,
		height: p.image_height,
		size: p.file_size,
		rating: p.rating,
		score: p.score,
		// The source is often a direct image link that expires; the artwork page does not.
		artistUrl: p.pixiv_id ? `https://www.pixiv.net/artworks/${p.pixiv_id}` : p.source || null,
		postedAt: p.created_at ? new Date(p.created_at) : null,
		parentId: p.parent_id || null,
		tags: TAG_FIELDS.flatMap((type) =>
			p[`tag_string_${type}`].split(' ').filter(Boolean).map((name) => ({ name, type }))
		),
		meta: {
			commentary: c
				? { title: c.original_title, body: c.original_description, titleEn: c.translated_title, bodyEn: c.translated_description }
				: null,
			notes: (p.notes ?? []).filter((n) => n.is_active)
				.map(({ x, y, width, height, body }) => ({ x, y, width, height, body }))
		}
	};
}

// The site wants the account's numeric id in the User-Agent. Looked up once per login.
const userIds = new Map<string, number>();
const userKey = (src: SourceRow) => `${src.id}:${src.apiUser}`;
const auth = (src: SourceRow) => ({ Authorization: `Basic ${btoa(`${src.apiUser}:${src.apiKey}`)}` });

async function ensureUserId(src: SourceRow) {
	if (!src.apiUser || !src.apiKey || userIds.has(userKey(src))) return;
	const res = await politeFetch(src.id, danbooru.minIntervalMs, new URL('/profile.json', src.baseUrl), auth(src));
	const { id } = (await res.json()) as { id?: number };
	if (typeof id !== 'number') throw new Error('Danbooru login failed: /profile.json has no user id');
	userIds.set(userKey(src), id);
}

// docs/sources/danbooru.md: global read limit 10 req/s for bursts, ~1 req/s for long sessions.
export const danbooru: Adapter = {
	minIntervalMs: 1000,
	apiUserLabel: 'API login (username, not id)',
	headers(src): Record<string, string> {
		const id = userIds.get(userKey(src));
		if (!src.apiUser || !src.apiKey || id === undefined) return {};
		// Basic auth keeps the key out of URLs and logs.
		return { ...auth(src), 'User-Agent': `${USER_AGENT} (user #${id})` };
	},
	postUrl: (src, id) => new URL(`/posts/${id}`, src.baseUrl).href,
	idsQueries: (ids) => [`id:${ids.join(',')}`],
	poolUrl: (src, id) => new URL(`/pools/${id}`, src.baseUrl).href,
	async pools(src, postIds) {
		const url = new URL('/pools.json', src.baseUrl);
		url.searchParams.set('search[post_ids_include_any]', postIds.join(','));
		url.searchParams.set('search[is_deleted]', 'false');
		// Only series (comics, page order). Collections are big unordered lists, not sets of pages.
		url.searchParams.set('search[category]', 'series');
		url.searchParams.set('limit', '1000');
		url.searchParams.set('only', 'id,name,post_ids');
		await ensureUserId(src);
		const res = await politeFetch(src.id, danbooru.minIntervalMs, url, danbooru.headers(src));
		const raw = (await res.json()) as { id: number; name: string; post_ids: number[] }[];
		return raw.map((p): SitePool => ({ id: p.id, title: p.name.replaceAll('_', ' '), postIds: p.post_ids }));
	},
	async fetchAfter(src, query, afterId) {
		const url = new URL('/posts.json', src.baseUrl);
		url.searchParams.set('tags', query);
		url.searchParams.set('limit', '200');
		// page=aN: the posts right after id N (returned newest first).
		url.searchParams.set('page', `a${afterId}`);
		url.searchParams.set('only', ONLY);
		await ensureUserId(src);
		const res = await politeFetch(src.id, danbooru.minIntervalMs, url, danbooru.headers(src)).catch((e: Error) => {
			// The limit depends on the account level (no account 2, Member 3, Gold+ none).
			const max = e.message.match(/more than (\d+) tags/)?.[1];
			throw max ? new Error(`${TOO_MANY_TAGS}: max ${max} with this account. Not checked here until you edit this source or press Check now.`) : e;
		});
		const raw = (await res.json()) as DanbooruPost[];
		return {
			posts: raw.map(mapDanbooru).filter((p): p is SitePost => p !== null),
			lastId: raw.reduce((m, p) => Math.max(m, p.id), afterId)
		};
	}
};
