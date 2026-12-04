import type { Rating } from '#lib/server/db/schema.ts';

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
	g: 'general', s: 'sensitive', q: 'questionable', e: 'explicit'
};
