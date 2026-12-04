import { parseQuery } from '#lib/query.ts';
import { can } from '#lib/server/perms.ts';
import { PAGE_SIZE, searchMedia } from '#lib/server/search.ts';

export const load = ({ url, locals }) => {
	const q = url.searchParams.get('q') ?? '';
	const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
	const rows = searchMedia(parseQuery(q), can(locals, 'media.unsafe'), page);
	return { q, page, media: rows.slice(0, PAGE_SIZE), hasNext: rows.length > PAGE_SIZE };
};
