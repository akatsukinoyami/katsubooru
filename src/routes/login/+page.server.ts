import { fail, redirect } from '@sveltejs/kit';
import { checkPassword, sessionToken, SESSION_COOKIE } from '#lib/server/auth.ts';

export const actions = {
	default: async ({ request, cookies, url }) => {
		const password = String((await request.formData()).get('password') ?? '');
		if (!checkPassword(password)) return fail(400, { wrong: true });
		cookies.set(SESSION_COOKIE, sessionToken(), {
			path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: 60 * 60 * 24 * 365
		});
		redirect(303, '/');
	}
};
