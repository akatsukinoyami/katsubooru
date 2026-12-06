import { redirect } from '@sveltejs/kit';
import { parseQuery } from '#lib/query.ts';
import { FRAME_COOKIE, parseFrameMode } from '#lib/frames.ts';
import { can } from '#lib/server/perms.ts';
import { THUMB_COOKIE, parseThumbSize } from '#lib/thumbSize.ts';
import { PAGE_SIZE, countMedia, pageTags, searchMedia } from '#lib/server/search.ts';

export const load = ({ url, locals, cookies }) => {
	const q = url.searchParams.get('q') ?? '';
	const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
	const query = parseQuery(q);
	// Blacklisted tags are hidden in SQL, so every page is still full.
	query.exclude.push(...locals.blacklist);
	const unsafe = can(locals, 'media.unsafe');
	// order:random: the seed goes into the URL at once, so Back and the page links keep the same order.
	const seed = query.order === 'random' ? Number(url.searchParams.get('seed')) || undefined : undefined;
	if (query.order === 'random' && !seed) {
		const to = new URL(url);
		to.searchParams.set('seed', String(Math.floor(Math.random() * 1e6) + 1));
		redirect(302, to.pathname + to.search);
	}
	const media = searchMedia(query, unsafe, page, seed).slice(0, PAGE_SIZE);
	// A tag or site filter makes a full count read every media. Then count only as far as the page numbers shown;
	// the last page stays unknown (its button is off). Without such filters (rating only) the count is cheap.
	const heavy = query.groups.length + query.exclude.length + query.sources.length + query.notSources.length + query.has.length + query.notHas.length > 0;
	const cap = heavy ? Math.max(9, page + 4) * PAGE_SIZE + 1 : -1;
	const n = countMedia(query, unsafe, cap);
	const lastKnown = n !== cap;
	const pages = Math.max(1, Math.ceil((lastKnown ? n : cap - 1) / PAGE_SIZE));
	return {
		title: q || undefined, q, page, pages, seed, lastKnown, frame: parseFrameMode(cookies.get(FRAME_COOKIE)), media,
		tags: pageTags(media.map((m) => m.id), unsafe), thumb: parseThumbSize(cookies.get(THUMB_COOKIE))
	};
};
