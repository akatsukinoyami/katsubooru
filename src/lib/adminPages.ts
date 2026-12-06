import { msg } from './i18n';

// Admin pages. The same permissions guard them in hooks.server.ts. short = label in the bottom bar (portrait screens).
export const ADMIN_PAGES = [
	{ href: '/admin', icon: 'subs', label: msg('Subscriptions'), short: msg('Subscriptions'), perm: 'subs.edit' },
	{ href: '/admin/sources', icon: 'source', label: msg('Sources and API keys'), short: msg('Sources'), perm: 'sources.edit' },
	{ href: '/admin/tags', icon: 'tags', label: msg('Tags'), short: msg('Tags'), perm: 'tags.edit' },
	{ href: '/admin/maintenance', icon: 'maintenance', label: msg('Maintenance'), short: msg('Maintenance'), perm: 'maintenance' },
	{ href: '/admin/log', icon: 'log', label: msg('Log'), short: msg('Log'), perm: 'log.view' },
	{ href: '/admin/users', icon: 'users', label: msg('Users'), short: msg('Users'), perm: 'users.manage' }
] as const;
