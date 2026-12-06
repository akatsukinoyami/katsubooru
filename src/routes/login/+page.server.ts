import { fail, redirect, type Cookies } from '@sveltejs/kit';
import { badAccount, checkLogin, hasUsers, makeFirstOwner, SESSION_COOKIE, SESSION_DAYS, setupKeyOk, startSession } from '#lib/server/auth.ts';
import { ADMIN_PASSWORD } from '#lib/server/config.ts';
import { msg } from '#lib/i18n.ts';

// No account yet: this page makes the first one (owner) instead of logging in.
export const load = () => ({ title: msg('Log in'), setup: !hasUsers(), needKey: ADMIN_PASSWORD !== '' });

function logIn(cookies: Cookies, url: URL, userId: number): never {
	cookies.set(SESSION_COOKIE, startSession(userId), {
		path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: SESSION_DAYS * 86400
	});
	redirect(303, '/');
}

const read = async (request: Request) => {
	const f = await request.formData();
	return { name: String(f.get('name') ?? '').trim(), password: String(f.get('password') ?? ''), key: String(f.get('key') ?? '') };
};

export const actions = {
	login: async ({ request, cookies, url }) => {
		const { name, password } = await read(request);
		const id = await checkLogin(name, password);
		if (!id) return fail(400, { error: msg('Wrong name or password.'), name });
		logIn(cookies, url, id);
	},
	setup: async ({ request, cookies, url }) => {
		const { name, password, key } = await read(request);
		// First: after setup, the key check must not answer guesses of ADMIN_PASSWORD.
		if (hasUsers()) return fail(400, { error: msg('An account exists already. Log in.'), name });
		if (!setupKeyOk(key)) return fail(400, { error: ADMIN_PASSWORD ? msg('Wrong ADMIN_PASSWORD.') : msg('Set ADMIN_PASSWORD in .env and restart first.'), name });
		const bad = badAccount(name, password);
		if (bad) return fail(400, { error: bad, name });
		const id = await makeFirstOwner(name, password);
		if (!id) return fail(400, { error: msg('An account exists already. Log in.'), name });
		logIn(cookies, url, id);
	}
};
