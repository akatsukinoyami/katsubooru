import { parseRating } from '../../rating';
import type { Rating } from '../db/schema';
import { politeFetch } from './http';
import { unknownTags } from './tagTypes';
import type { Adapter, SiteMeta, SitePost, SourceRow } from './types';

// One adapter for the Gelbooru "dapi" API: gelbooru.com and api.rule34.xxx. See docs/sources/gelbooru.md.
// Gelbooru answers {"@attributes":…, "post":[…]}, rule34 a plain array. Field names differ a little too.
type DapiPost = {
	id: number;
	md5?: string; // gelbooru
	hash?: string; // rule34
	file_url?: string;
	image?: string;
	width: number;
	height: number;
	rating: string;
	score: number | null;
	source?: string;
	created_at?: string;
	parent_id?: number | string; // 0 or "" = none
	tags: string;
	tag_info?: { tag: string; type: string | number }[]; // rule34 with fields=tag_info
	has_notes?: string | boolean; // gelbooru "true"/"false", rule34 true/false
};

// Gelbooru tag type numbers; rule34 tag_info may give the words instead.
const TAG_TYPES: Record<string, string> = {
	0: 'general', 1: 'artist', 3: 'copyright', 4: 'character', 5: 'meta',
	general: 'general', artist: 'artist', copyright: 'copyright', character: 'character', metadata: 'meta', meta: 'meta'
};

// Gelbooru sends some tag names HTML-escaped (e.g. `&#039;`).
const unescape = (s: string) =>
	s.replace(/&(amp|quot|lt|gt|#0?39);/g, (_, e: string) => ({ amp: '&', quot: '"', lt: '<', gt: '>' })[e] ?? "'");

const API_PAGE = 100; // the documented default; rule34 allows 1000 but one size keeps it simple

function rating(raw: string): Rating {
	// Old-style "safe" (rule34) covers what Danbooru now calls general AND sensitive. Keep it out of the anonymous view.
	if (raw === 'safe') return 's';
	return parseRating(raw) ?? 'e';
}

export function mapDapi(p: DapiPost, typeOf: (name: string) => string): SitePost | null {
	const md5 = p.md5 ?? p.hash;
	if (!p.file_url || !md5) return null;
	const ext = (p.image ?? p.file_url).split('.').pop()!.toLowerCase();
	return {
		id: p.id,
		md5,
		fileUrl: p.file_url,
		ext,
		width: p.width,
		height: p.height,
		size: 0, // not in the API; the real size is measured on download
		rating: rating(p.rating),
		score: p.score,
		artistUrl: p.source || null,
		postedAt: p.created_at ? new Date(p.created_at) : null,
		parentId: Number(p.parent_id) || null,
		tags: unescape(p.tags).split(' ').filter(Boolean).map((name) => ({ name, type: typeOf(name) }))
	};
}

/** Parse a dapi answer. Errors come as a 200 with a JSON string ("Missing authentication…"). */
async function readJson<T>(res: Response): Promise<T | null> {
	const text = (await res.text()).trim();
	if (!text) return null;
	// A web page instead of data: site down, maintenance or a bot check. Its title says which.
	if (text.startsWith('<')) throw new Error(`the site sent a web page, not data: "${text.match(/<title>([^<]*)/i)?.[1]?.trim() ?? text.slice(0, 80)}"`);
	const v = JSON.parse(text);
	if (typeof v === 'string') throw new Error(v);
	return v as T;
}

// Tag types do not come with gelbooru posts. From our tag table, else looked up once per name.
const knownTypes = new Map<string, string>();

async function lookupTypes(src: SourceRow, names: string[]) {
	const todo = unknownTags(knownTypes, names);
	for (let i = 0; i < todo.length; i += API_PAGE) {
		const batch = todo.slice(i, i + API_PAGE);
		const res = await politeFetch(src.id, gelbooru.minIntervalMs, apiUrl(src, 'tag', { names: batch.join(' '), limit: String(API_PAGE) }));
		const data = await readJson<{ tag?: { name: string; type: number }[] }>(res);
		for (const t of data?.tag ?? []) knownTypes.set(unescape(t.name), TAG_TYPES[t.type] ?? 'general');
		for (const n of batch) if (!knownTypes.has(n)) knownTypes.set(n, 'general');
	}
}

function apiUrl(src: SourceRow, s: 'post' | 'tag' | 'note', params: Record<string, string>) {
	const url = new URL('/index.php', src.baseUrl);
	url.search = new URLSearchParams({ page: 'dapi', s, q: 'index', json: '1', ...params }).toString();
	// Both sites take the key as URL params only. politeFetch errors log the path, not the query.
	if (src.apiUser && src.apiKey) {
		url.searchParams.set('user_id', src.apiUser);
		url.searchParams.set('api_key', src.apiKey);
	}
	return url;
}

/** Parse the note list. Notes come as XML only: the API ignores json=1 for them. */
export function parseNotesXml(xml: string): SiteMeta['notes'] {
	return [...xml.matchAll(/<note\s([^>]*?)\/?>/g)]
		.map((m) => Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map(([, k, v]) => [k, unescape(v)])))
		.filter((a) => a.is_active === 'true')
		.map((a) => ({ x: +a.x, y: +a.y, width: +a.width, height: +a.height, body: a.body ?? '' }));
}

async function fetchNotes(src: SourceRow, postId: number) {
	const res = await politeFetch(src.id, gelbooru.minIntervalMs, apiUrl(src, 'note', { post_id: String(postId) }));
	return parseNotesXml(await res.text());
}

// No published rate limit on either site. 1 req/s, same as the Danbooru long-session advice.
export const gelbooru: Adapter = {
	minIntervalMs: 1000,
	apiUserLabel: 'API user id (number, from account options)',
	// Only used for file downloads. Without a Referer from the site, gelbooru redirects images to a hotlink HTML page.
	headers: (src) => ({ Referer: gelbooru.postUrl(src, 0).replace(/index\.php.*/, '') }),
	// rule34's API host is api.rule34.xxx; its post pages live on rule34.xxx.
	// The API has no "many ids" query ({id:1 ~ id:2} gives nothing), so one id per query.
	idsQueries: (ids) => ids.map((id) => `id:${id}`),
	postUrl: (src, id) => {
		const u = new URL('/index.php', src.baseUrl);
		u.hostname = u.hostname.replace(/^api\./, '');
		u.search = `page=post&s=view&id=${id}`;
		return u.href;
	},
	async fetchAfter(src, query, afterId) {
		const url = apiUrl(src, 'post', {
			tags: `${query} id:>${afterId} sort:id:asc`,
			limit: String(API_PAGE),
			fields: 'tag_info' // rule34 only; gelbooru ignores it
		});
		const data = await readJson<DapiPost[] | { post?: DapiPost[] }>(await politeFetch(src.id, gelbooru.minIntervalMs, url));
		const raw = (Array.isArray(data) ? data : data?.post) ?? [];
		const inline = new Map(raw.flatMap((p) => p.tag_info ?? []).map((t) => [unescape(t.tag), TAG_TYPES[t.type] ?? 'general']));
		if (!inline.size) await lookupTypes(src, raw.flatMap((p) => unescape(p.tags).split(' ').filter(Boolean)));
		const typeOf = (n: string) => inline.get(n) ?? knownTypes.get(n) ?? 'general';
		const posts: SitePost[] = [];
		for (const r of raw) {
			const p = mapDapi(r, typeOf);
			if (!p) continue;
			// One extra request, only for posts that have notes. No commentary on these sites.
			p.meta = { commentary: null, notes: String(r.has_notes) === 'true' ? await fetchNotes(src, r.id) : [] };
			posts.push(p);
		}
		return {
			posts,
			lastId: raw.reduce((m, p) => Math.max(m, p.id), afterId)
		};
	}
};
