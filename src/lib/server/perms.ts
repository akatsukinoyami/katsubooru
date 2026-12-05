import { error } from '@sveltejs/kit';

export type Role = 'anon' | 'user' | 'admin';
/** Roles an account can have. */
export const ROLES = ['user', 'admin'] as const;

// One permission per kind of action. Pages and form actions check these, never the role.
export type Perm =
	| 'media.unsafe' // see media that is not `general`
	| 'media.retag' // the wand: tag one media again with the model
	| 'sets.edit' // make or undo a set, download its missing pages
	| 'subs.edit' // subscriptions: add, edit, stars, on/off, sites on/off
	| 'subs.check' // "check now" (rescan)
	| 'sources.edit' // sites and API keys
	| 'tags.edit' // tag aliases
	| 'maintenance'
	| 'log.view'
	| 'users.manage';

export const ROLE_PERMS: Record<Role, Perm[]> = {
	anon: [],
	user: ['media.unsafe'],
	admin: ['media.unsafe', 'media.retag', 'sets.edit', 'subs.edit', 'subs.check', 'sources.edit', 'tags.edit', 'maintenance', 'log.view', 'users.manage']
};

export const can = (locals: { role: Role }, perm: Perm) => ROLE_PERMS[locals.role].includes(perm);

/** Stops the request with 403 when the viewer does not have the permission. */
export function need(locals: { role: Role }, perm: Perm) {
	if (!can(locals, perm)) error(403, 'Forbidden');
}
