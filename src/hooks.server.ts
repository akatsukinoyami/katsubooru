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

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** CSRF: a form post must come from a page on the address the browser used (IP, mDNS name, …), not from another site. */
export const crossSite = (r: Request) =>
	MUTATING.has(r.method) && URL.parse(r.headers.get('origin') ?? '')?.host !== r.headers.get('host');

export const handle: Handle = async ({ event, resolve }) => {
	if (crossSite(event.request)) error(403, 'Cross-site form submissions are forbidden');
	event.locals.role = roleFromCookie(event.cookies.get(SESSION_COOKIE));
	const p = event.url.pathname;
	const need = ADMIN_ROUTES.find(([prefix]) => p === prefix || p.startsWith(prefix + '/'))?.[1];
	if (need && !can(event.locals, need)) error(404, 'Not found');
	// shortcut: logs every request to find what hangs the NAS (kernel 3.10). Remove once found.
	const t = performance.now(), what = `${event.request.method} ${p}${event.url.search}`;
	console.log(`IN  ${what}`);
	const res = await resolve(event);
	console.log(`OUT ${what} ${res.status} ${Math.round(performance.now() - t)}ms`);
	return res;
};
