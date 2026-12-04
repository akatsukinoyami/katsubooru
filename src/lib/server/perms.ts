export type Role = 'anon' | 'user' | 'admin';
export type Perm = 'media.unsafe' | 'admin.sources' | 'admin.subscriptions' | 'admin.tags' | 'admin.users';

const ROLE_PERMS: Record<Role, Perm[]> = {
	anon: [],
	user: ['media.unsafe'],
	admin: ['media.unsafe', 'admin.sources', 'admin.subscriptions', 'admin.tags', 'admin.users']
};

export const can = (locals: { role: Role }, perm: Perm) => ROLE_PERMS[locals.role].includes(perm);
