import { json } from '@sveltejs/kit';
import { normTag } from '#lib/query.ts';
import { can } from '#lib/server/perms.ts';
import { suggestTags } from '#lib/server/search.ts';

export const GET = ({ url, locals }) => {
	const prefix = normTag(url.searchParams.get('q') ?? '');
	return json(prefix ? suggestTags(prefix, can(locals, 'media.unsafe')) : []);
};
