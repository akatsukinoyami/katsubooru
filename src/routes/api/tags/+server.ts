import { json } from '@sveltejs/kit';
import { normTag } from '#lib/query.ts';
import { fromRussianLayout } from '#lib/text.ts';
import { can } from '#lib/server/perms.ts';
import { suggestHas, suggestOrders, suggestSources, suggestTags } from '#lib/server/search.ts';

export const GET = ({ url, locals }) => {
	const prefix = normTag(url.searchParams.get('q') ?? '');
	const unsafe = can(locals, 'media.unsafe');
	if (prefix.startsWith('source:')) return json(suggestSources(prefix.slice(7), unsafe));
	if (prefix.startsWith('order:')) return json(suggestOrders(prefix.slice(6)));
	if (prefix.startsWith('has:')) return json(suggestHas(prefix.slice(4), unsafe));
	if (!prefix) return json([]);
	const found = suggestTags(prefix, unsafe);
	// Typed on the Russian layout by mistake: also the tags the same keys spell in English. `typed` = what to show crossed out.
	const en = fromRussianLayout(prefix);
	const fixed = en ? suggestTags(en, unsafe).map((t) => ({ ...t, typed: prefix })) : [];
	return json([...found, ...fixed].slice(0, 10));
};
