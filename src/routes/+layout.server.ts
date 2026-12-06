import { can, ROLE_PERMS } from '#lib/server/perms.ts';

export const load = ({ locals }) => ({
	lang: locals.lang,
	user: locals.user?.name,
	perms: ROLE_PERMS[locals.role],
	// Same check as the /admin page itself (hooks.server.ts).
	isAdmin: can(locals, 'subs.edit')
});
