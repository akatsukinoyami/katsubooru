import type { Rating } from '#lib/server/db/schema.ts';
import { msg } from './i18n';

const ORDER: Rating[] = ['g', 's', 'q', 'e'];
const WORDS: Record<string, Rating> = {
	g: 'g', general: 'g', safe: 'g',
	s: 's', sensitive: 's',
	q: 'q', questionable: 'q',
	e: 'e', explicit: 'e'
};

export const parseRating = (v: string): Rating | undefined => WORDS[v.toLowerCase()];

/** Media found on several sites gets the strictest rating of its posts. */
export const strictest = (...r: Rating[]): Rating => ORDER[Math.max(...r.map((x) => ORDER.indexOf(x)))];

export const RATING_LABEL: Record<Rating, string> = {
	g: msg('General'), s: msg('Sensitive'), q: msg('Questionable'), e: msg('Explicit')
};

// `rating:g`, `rating:g,s`, `-rating:e`. Sites ignore words they do not know and send everything.
const RATING_TOKEN = /(^|\s)(-?)rating:(\S+)/gi;

/** Which ratings a subscription query lets in. We check it too: a site may ignore the tag. */
export function ratingFilter(query: string): (r: Rating) => boolean {
	let allow: Set<Rating> | null = null;
	const deny = new Set<Rating>();
	for (const [, , neg, list] of query.matchAll(RATING_TOKEN)) {
		const rs = list.split(',').map(parseRating).filter((r): r is Rating => !!r);
		if (neg) rs.forEach((r) => deny.add(r));
		else allow = new Set(rs.filter((r) => !allow || allow.has(r))); // two rating: tags = both must match
	}
	return (r) => (!allow || allow.has(r)) && !deny.has(r);
}

/** Write rating: values the way a site spells them. */
export const siteRatings = (query: string, words: Partial<Record<Rating, string>>) =>
	query.replace(RATING_TOKEN, (_, pre: string, neg: string, list: string) =>
		`${pre}${neg}rating:${list.split(',').map((v) => words[parseRating(v)!] ?? v).join(',')}`);
