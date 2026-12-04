import type { Rating } from '../db/schema';
import { USER_AGENT } from '../config';
import { politeFetch } from './http';
import type { Adapter, SitePost } from './types';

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

// docs/sources/danbooru.md: global read limit 10 req/s for bursts, ~1 req/s for long sessions.
export const danbooru: Adapter = {
	minIntervalMs: 1000,
	headers: (src): Record<string, string> =>
		src.apiUser && src.apiKey
			? {
					// Basic auth keeps the key out of URLs and logs. The site asks for the user in the User-Agent.
					Authorization: `Basic ${btoa(`${src.apiUser}:${src.apiKey}`)}`,
					'User-Agent': `${USER_AGENT} (user ${src.apiUser})`
				}
			: {},
	postUrl: (src, id) => new URL(`/posts/${id}`, src.baseUrl).href,
	async fetchAfter(src, query, afterId) {
		const url = new URL('/posts.json', src.baseUrl);
		url.searchParams.set('tags', query);
		url.searchParams.set('limit', '200');
		// page=aN: the posts right after id N (returned newest first).
		url.searchParams.set('page', `a${afterId}`);
		const res = await politeFetch(src.id, danbooru.minIntervalMs, url, danbooru.headers(src));
		const raw = (await res.json()) as DanbooruPost[];
		return {
			posts: raw.map(mapDanbooru).filter((p): p is SitePost => p !== null),
			lastId: raw.reduce((m, p) => Math.max(m, p.id), afterId)
		};
	}
};
