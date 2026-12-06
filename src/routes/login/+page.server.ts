import { fail, redirect, type Cookies } from '@sveltejs/kit';
import { badAccount, checkLogin, hasUsers, makeFirstAdmin, SESSION_COOKIE, SESSION_DAYS, setupKeyOk, startSession } from '#lib/server/auth.ts';
import { ADMIN_PASSWORD } from '#lib/server/config.ts';

// No account yet: this page makes the first one (admin) instead of logging in.
export const load = () => ({ title: 'Log in', setup: !hasUsers(), needKey: ADMIN_PASSWORD !== '' });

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
		if (!id) return fail(400, { error: 'Wrong name or password.', name });
		logIn(cookies, url, id);
	},
	setup: async ({ request, cookies, url }) => {
		const { name, password, key } = await read(request);
		if (!setupKeyOk(key)) return fail(400, { error: 'Wrong ADMIN_PASSWORD.', name });
		const bad = badAccount(name, password);
		if (bad) return fail(400, { error: bad, name });
		const id = await makeFirstAdmin(name, password);
		if (!id) return fail(400, { error: 'An account exists already. Log in.', name });
		logIn(cookies, url, id);
	}
};
