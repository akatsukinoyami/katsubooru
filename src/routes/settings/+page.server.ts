import { BLACKLIST_COOKIE, parseBlacklist } from '#lib/query.ts';

export const load = ({ cookies }) => ({ blacklist: parseBlacklist(cookies.get(BLACKLIST_COOKIE)).join(' ') });

export const actions = {
	// shortcut: a cookie holds ~4 KB (~200 tags). Move to the user row when accounts exist.
	default: async ({ request, cookies, url }) => {
		const tags = parseBlacklist(String((await request.formData()).get('blacklist') ?? '')).join(' ').slice(0, 3500);
		cookies.set(BLACKLIST_COOKIE, tags, {
			path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: 60 * 60 * 24 * 365
		});
		return { saved: true };
	}
};
