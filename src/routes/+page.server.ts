import { parseQuery } from '#lib/query.ts';
import { FRAME_COOKIE, parseFrameMode } from '#lib/frames.ts';
import { can } from '#lib/server/perms.ts';
import { PAGE_SIZE, countMedia, searchMedia } from '#lib/server/search.ts';

export const load = ({ url, locals, cookies }) => {
	const q = url.searchParams.get('q') ?? '';
	const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
	const query = parseQuery(q);
	// Blacklisted tags are hidden in SQL, so every page is still full.
	query.exclude.push(...locals.blacklist);
	const unsafe = can(locals, 'media.unsafe');
	const media = searchMedia(query, unsafe, page).slice(0, PAGE_SIZE);
	const pages = Math.max(1, Math.ceil(countMedia(query, unsafe) / PAGE_SIZE));
	return { title: q || undefined, q, page, pages, frame: parseFrameMode(cookies.get(FRAME_COOKIE)), media };
};
