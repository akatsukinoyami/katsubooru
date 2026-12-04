import { BLACKLIST_COOKIE, parseBlacklist } from '#lib/query.ts';

export const load = ({ cookies }) => ({ blacklist: parseBlacklist(cookies.get(BLACKLIST_COOKIE)).join(' ') });

export const actions = {
	// Anonymous users only. Logged-in users will keep it in the user row (PLAN.md, step 7).
	// shortcut: a cookie holds ~4 KB (~200 tags), fine for anonymous users.
	default: async ({ request, cookies, url }) => {
		const tags = parseBlacklist(String((await request.formData()).get('blacklist') ?? '')).join(' ').slice(0, 3500);
		cookies.set(BLACKLIST_COOKIE, tags, {
			path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: 60 * 60 * 24 * 365
		});
		return { saved: true };
	}
};
