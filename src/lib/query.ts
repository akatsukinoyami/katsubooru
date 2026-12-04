import { parseRating } from './rating';
import type { Rating } from '#lib/server/db/schema.ts';

export type ParsedQuery = {
	/** AND of groups; a group is an OR of tags. A plain tag is a group of one. */
	groups: string[][];
	exclude: string[];
	rating?: Rating;
};

export const normTag = (t: string) => t.trim().toLowerCase().replace(/\s+/g, '_');

/** Booru syntax: `a b -c {d ~ e} rating:s`. Space = AND, `-` = NOT, `{x ~ y}` = OR. */
export function parseQuery(q: string): ParsedQuery {
	const res: ParsedQuery = { groups: [], exclude: [] };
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
		} else if (t.startsWith('-') && t.length > 1) res.exclude.push(normTag(t.slice(1)));
		else res.groups.push([normTag(t)]);
	}
	return res;
}

export const BLACKLIST_COOKIE = 'blacklist';

/** Blacklist cookie: tags split on spaces. Bad or empty input gives []. */
export const parseBlacklist = (s: string | undefined) =>
	[...new Set((s ?? '').split(/\s+/).map(normTag).filter(Boolean))];
