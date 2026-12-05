import { BLACKLIST_COOKIE, parseBlacklist } from '#lib/query.ts';
import { FRAME_COOKIE, parseFrameMode } from '#lib/frames.ts';

export const load = ({ cookies }) => ({
	blacklist: parseBlacklist(cookies.get(BLACKLIST_COOKIE)).join(' '),
	frame: parseFrameMode(cookies.get(FRAME_COOKIE))
});

export const actions = {
	// Anonymous users only. Logged-in users will keep it in the user row (PLAN.md, step 7).
	// shortcut: a cookie holds ~4 KB (~200 tags), fine for anonymous users.
	default: async ({ request, cookies, url }) => {
		const f = await request.formData();
		const opts = { path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: 60 * 60 * 24 * 365 } as const;
		cookies.set(BLACKLIST_COOKIE, parseBlacklist(String(f.get('blacklist') ?? '')).join(' ').slice(0, 3500), opts);
		cookies.set(FRAME_COOKIE, parseFrameMode(String(f.get('frame'))), opts);
		return { saved: true };
	}
};
