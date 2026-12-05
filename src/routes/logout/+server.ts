import { redirect } from '@sveltejs/kit';
import { endSession, SESSION_COOKIE } from '#lib/server/auth.ts';

export const POST = ({ cookies }) => {
	endSession(cookies.get(SESSION_COOKIE));
	cookies.delete(SESSION_COOKIE, { path: '/' });
	redirect(303, '/');
};
