import { can } from '#lib/server/perms.ts';

export const load = ({ locals }) => ({
	loggedIn: locals.role !== 'anon',
	isAdmin: can(locals, 'admin.subscriptions')
});
