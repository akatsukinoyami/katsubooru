import { parseRating } from './rating';
import type { Rating } from '#lib/server/db/schema.ts';

export type ParsedQuery = {
	/** AND of groups; a group is an OR of tags. A plain tag is a group of one. */
	groups: string[][];
	exclude: string[];
	rating?: Rating;
	/** `source:x` / `-source:x`: site name as in admin, lower case, spaces as `_`. */
	sources: string[];
	notSources: string[];
	/** `has:x` / `-has:x`, x in HAS. */
	has: Has[];
	notHas: Has[];
	/** `order:x`, x in ORDERS. None = newest first. */
	order?: Order;
};

/** `has:` metatags, as on Danbooru. autotags = tags from the model, sitetags = tags from a site. */
export const HAS = ['autotags', 'sitetags', 'notes'] as const;
export type Has = (typeof HAS)[number];

/** `order:` metatags, as on Danbooru. id = oldest first; filesize, mpixels = biggest first; landscape = widest first. */
export const ORDERS = ['id', 'id_desc', 'random', 'filesize', 'mpixels', 'landscape', 'portrait'] as const;
export type Order = (typeof ORDERS)[number];

export const normTag = (t: string) => t.trim().toLowerCase().replace(/\s+/g, '_');

/** Booru syntax: `a b -c {d ~ e} rating:s source:gelbooru has:notes order:random`. Space = AND, `-` = NOT, `{x ~ y}` = OR. */
export function parseQuery(q: string): ParsedQuery {
	const res: ParsedQuery = { groups: [], exclude: [], sources: [], notSources: [], has: [], notHas: [] };
	// Pull out OR groups first, the rest is split on spaces.
	const rest = q.replace(/\{([^}]*)\}/g, (_, inner: string) => {
		const tags = inner.split('~').map(normTag).filter(Boolean);
		if (tags.length) res.groups.push(tags);
		return ' ';
	});
	for (const raw of rest.split(/\s+/).filter(Boolean)) {
		const t = raw.toLowerCase();
		if (t.startsWith('rating:')) {
			const r = parseRating(t.slice(7));
			if (r) res.rating = r;
		} else if (/^-?source:./.test(t)) {
			(t.startsWith('-') ? res.notSources : res.sources).push(normTag(t.slice(t.indexOf(':') + 1)));
		} else if (t.startsWith('order:') && ORDERS.includes(t.slice(6) as Order)) {
			res.order = t.slice(6) as Order;
		} else if (/^-?has:/.test(t) && HAS.includes(t.slice(t.indexOf(':') + 1) as Has)) {
			(t.startsWith('-') ? res.notHas : res.has).push(t.slice(t.indexOf(':') + 1) as Has);
		} else if (t.startsWith('-') && t.length > 1) res.exclude.push(normTag(t.slice(1)));
		else res.groups.push([normTag(t)]);
	}
	return res;
}

export const BLACKLIST_COOKIE = 'blacklist';

/** Blacklist cookie: tags split on spaces. Bad or empty input gives []. */
export const parseBlacklist = (s: string | undefined) =>
	[...new Set((s ?? '').split(/\s+/).map(normTag).filter(Boolean))];

/**
 * True when every post `narrow` finds is also found by `wide` (both ways = the same query).
 * Rule: each OR group of `wide` holds some whole group of `narrow`; `wide`'s other filters are all in `narrow`.
 * shortcut: tag aliases are not followed, so `cat_ears` and its alias `nekomimi` count as different tags.
 */
export function covers(wide: ParsedQuery, narrow: ParsedQuery) {
	const within = (a: string[], b: string[]) => a.every((x) => b.includes(x));
	return wide.groups.every((g) => narrow.groups.some((n) => within(n, g)))
		&& within(wide.exclude, narrow.exclude)
		&& (!wide.rating || wide.rating === narrow.rating)
		&& within(wide.sources, narrow.sources)
		&& within(wide.notSources, narrow.notSources)
		&& within(wide.has, narrow.has)
		&& within(wide.notHas, narrow.notHas);
}
