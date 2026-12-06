import { error } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { sessionUser, SESSION_COOKIE } from '#lib/server/auth.ts';
import { can, type Perm } from '#lib/server/perms.ts';
import { BLACKLIST_COOKIE, parseBlacklist } from '#lib/query.ts';
import { LANG_COOKIE, pickLang } from '#lib/i18n.ts';

// Every admin page and its form actions are guarded here, by path prefix. First match wins.
// Actions that need another permission than their page check it themselves (need()).
const ADMIN_ROUTES: [string, Perm][] = [
	['/admin/sources', 'sources.edit'],
	['/admin/maintenance', 'maintenance'],
	['/admin/tags', 'tags.edit'],
	['/admin/log', 'log.view'],
	['/admin/users', 'users.manage'],
	['/admin', 'subs.edit']
];

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** CSRF: a form post must come from a page on the address the browser used (IP, mDNS name, …), not from another site. */
export const crossSite = (r: Request) =>
	MUTATING.has(r.method) && URL.parse(r.headers.get('origin') ?? '')?.host !== r.headers.get('host');

export const handle: Handle = async ({ event, resolve }) => {
	if (crossSite(event.request)) error(403, 'Cross-site form submissions are forbidden');
	const u = sessionUser(event.cookies.get(SESSION_COOKIE));
	event.locals.role = u?.role ?? 'anon';
	event.locals.user = u && { id: u.id, name: u.name };
	// Accounts keep the blacklist in the user row, anonymous users in a cookie.
	event.locals.blacklist = parseBlacklist(u ? u.blacklist : event.cookies.get(BLACKLIST_COOKIE));
	event.locals.lang = pickLang(event.cookies.get(LANG_COOKIE), event.request.headers.get('accept-language'));
	const p = event.url.pathname;
	const need = ADMIN_ROUTES.find(([prefix]) => p === prefix || p.startsWith(prefix + '/'))?.[1];
	if (need && !can(event.locals, need)) error(404, 'Not found');
	return resolve(event, { transformPageChunk: ({ html }) => html.replace('%lang%', event.locals.lang) });
};
