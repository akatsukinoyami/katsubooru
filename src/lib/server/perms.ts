import { error } from '@sveltejs/kit';

/** Roles an account can have. owner = admin who may also make and change admins. */
export const ROLES = ['user', 'admin', 'owner'] as const;
export type AccountRole = (typeof ROLES)[number];
export type Role = 'anon' | AccountRole;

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
	| 'notes.edit' // move and resize translation notes on a picture
	| 'users.manage' // accounts with the role `user`
	| 'admins.manage'; // accounts with the role `admin` or `owner`

export const ROLE_PERMS: Record<Role, Perm[]> = {
	anon: [],
	user: ['media.unsafe'],
	admin: ['media.unsafe', 'media.retag', 'sets.edit', 'subs.edit', 'subs.check', 'sources.edit', 'tags.edit', 'maintenance', 'log.view', 'notes.edit', 'users.manage'],
	owner: ['media.unsafe', 'media.retag', 'sets.edit', 'subs.edit', 'subs.check', 'sources.edit', 'tags.edit', 'maintenance', 'log.view', 'notes.edit', 'users.manage', 'admins.manage']
};

export const can = (locals: { role: Role }, perm: Perm) => (ROLE_PERMS[locals.role] ?? []).includes(perm);

/** Stops the request with 403 when the viewer does not have the permission. */
export function need(locals: { role: Role }, perm: Perm) {
	if (!can(locals, perm)) error(403, 'Forbidden');
}

/** May the viewer make, change or delete an account with this role? */
export const canManage = (locals: { role: Role }, role: AccountRole) => can(locals, role === 'user' ? 'users.manage' : 'admins.manage');
