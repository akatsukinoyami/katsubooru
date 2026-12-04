import { json } from '@sveltejs/kit';
import { normTag } from '#lib/query.ts';
import { can } from '#lib/server/perms.ts';
import { suggestSources, suggestTags } from '#lib/server/search.ts';

export const GET = ({ url, locals }) => {
	const prefix = normTag(url.searchParams.get('q') ?? '');
	const unsafe = can(locals, 'media.unsafe');
	if (prefix.startsWith('source:')) return json(suggestSources(prefix.slice(7), unsafe));
	return json(prefix ? suggestTags(prefix, unsafe) : []);
};
