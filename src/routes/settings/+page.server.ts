import { fail } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { BLACKLIST_COOKIE, parseBlacklist } from '#lib/query.ts';
import { FRAME_COOKIE, parseFrameMode } from '#lib/frames.ts';
import { badAccount, checkLogin, SESSION_COOKIE, setPassword } from '#lib/server/auth.ts';
import { db, schema } from '#lib/server/db/index.ts';
import { NOTES_COOKIE, parseNotesMode } from '#lib/text.ts';
import { LANG_COOKIE, msg, pickLang } from '#lib/i18n.ts';

export const load = ({ cookies, locals }) => ({
	title: msg('Settings'),
	lang: locals.lang,
	blacklist: locals.blacklist.join(' '),
	frame: parseFrameMode(cookies.get(FRAME_COOKIE)),
	notes: parseNotesMode(cookies.get(NOTES_COOKIE))
});

export const actions = {
	// Blacklist: in the user row for accounts, in a cookie for anonymous users. The frame is per browser.
	// shortcut: a cookie holds ~4 KB (~200 tags), fine for anonymous users.
	save: async ({ request, cookies, url, locals }) => {
		const f = await request.formData();
		const opts = { path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: 60 * 60 * 24 * 365 } as const;
		// Same cap as the cookie: every search binds each tag.
		const blacklist = parseBlacklist(String(f.get('blacklist') ?? '')).join(' ').slice(0, 3500);
		if (locals.user) db.update(schema.user).set({ blacklist }).where(eq(schema.user.id, locals.user.id)).run();
		else cookies.set(BLACKLIST_COOKIE, blacklist, opts);
		cookies.set(FRAME_COOKIE, parseFrameMode(String(f.get('frame'))), opts);
		cookies.set(NOTES_COOKIE, parseNotesMode(String(f.get('notes'))), opts);
		cookies.set(LANG_COOKIE, pickLang(String(f.get('lang')), null), opts);
		return { saved: true };
	},
	// Other browsers logged in to this account are logged out.
	password: async ({ request, cookies, locals }) => {
		if (!locals.user) return fail(403, { pwError: msg('Log in first.') });
		const f = await request.formData();
		const next = String(f.get('new') ?? '');
		if (!(await checkLogin(locals.user.name, String(f.get('current') ?? '')))) return fail(400, { pwError: msg('The current password is wrong.') });
		const bad = badAccount(locals.user.name, next);
		if (bad) return fail(400, { pwError: bad });
		await setPassword(locals.user.id, next, cookies.get(SESSION_COOKIE));
		return { pwSaved: true };
	}
};
