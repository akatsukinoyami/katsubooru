import { BLACKLIST_COOKIE, parseBlacklist, parseQuery } from '#lib/query.ts';
import { FRAME_COOKIE, parseFrameMode } from '#lib/frames.ts';
import { can } from '#lib/server/perms.ts';
import { PAGE_SIZE, searchMedia } from '#lib/server/search.ts';

export const load = ({ url, locals, cookies }) => {
	const q = url.searchParams.get('q') ?? '';
	const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
	const query = parseQuery(q);
	// Blacklisted tags are hidden in SQL, so every page is still full.
	query.exclude.push(...parseBlacklist(cookies.get(BLACKLIST_COOKIE)));
	const rows = searchMedia(query, can(locals, 'media.unsafe'), page);
	return { q, page, frame: parseFrameMode(cookies.get(FRAME_COOKIE)), media: rows.slice(0, PAGE_SIZE), hasNext: rows.length > PAGE_SIZE };
};
