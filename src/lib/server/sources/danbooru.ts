import type { Rating } from '../db/schema';
import { USER_AGENT } from '../config';
import { politeFetch } from './http';
import type { Adapter, SitePost, SourceRow } from './types';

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
	tag_string_general: string;
	tag_string_artist: string;
	tag_string_character: string;
	tag_string_copyright: string;
	tag_string_meta: string;
};

const TAG_FIELDS = ['general', 'artist', 'character', 'copyright', 'meta'] as const;

export function mapDanbooru(p: DanbooruPost): SitePost | null {
	// Banned or restricted posts come without file_url/md5.
	if (!p.file_url || !p.md5) return null;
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
		artistUrl: p.source || null,
		postedAt: p.created_at ? new Date(p.created_at) : null,
		tags: TAG_FIELDS.flatMap((type) =>
			p[`tag_string_${type}`].split(' ').filter(Boolean).map((name) => ({ name, type }))
		)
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
	async fetchAfter(src, query, afterId) {
		const url = new URL('/posts.json', src.baseUrl);
		url.searchParams.set('tags', query);
		url.searchParams.set('limit', '200');
		// page=aN: the posts right after id N (returned newest first).
		url.searchParams.set('page', `a${afterId}`);
		await ensureUserId(src);
		const res = await politeFetch(src.id, danbooru.minIntervalMs, url, danbooru.headers(src));
		const raw = (await res.json()) as DanbooruPost[];
		return {
			posts: raw.map(mapDanbooru).filter((p): p is SitePost => p !== null),
			lastId: raw.reduce((m, p) => Math.max(m, p.id), afterId)
		};
	}
};
