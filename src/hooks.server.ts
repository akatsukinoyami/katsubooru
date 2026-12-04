import { error } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { roleFromCookie, SESSION_COOKIE } from '#lib/server/auth.ts';
import { can, type Perm } from '#lib/server/perms.ts';

// Every admin route and its form actions are guarded here, by path prefix.
const ADMIN_ROUTES: [string, Perm][] = [
	['/admin/sources', 'admin.sources'],
	['/admin/maintenance', 'admin.sources'],
	['/admin', 'admin.subscriptions']
];

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.role = roleFromCookie(event.cookies.get(SESSION_COOKIE));
	const p = event.url.pathname;
	const need = ADMIN_ROUTES.find(([prefix]) => p === prefix || p.startsWith(prefix + '/'))?.[1];
	if (need && !can(event.locals, need)) error(404, 'Not found');
	return resolve(event);
};
