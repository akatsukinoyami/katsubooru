import { fail } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { badAccount, hashPassword, setPassword } from '#lib/server/auth.ts';
import { db, schema } from '#lib/server/db/index.ts';
import { ROLES } from '#lib/server/perms.ts';

// The page and its actions need 'users.manage' (hooks.server.ts).
const { user } = schema;

export const load = ({ locals }) => ({
	users: db.select({ id: user.id, name: user.name, role: user.role, createdAt: user.createdAt }).from(user).orderBy(user.name).all(),
	me: locals.user!.id,
	roles: ROLES
});

const roleOf = (f: FormData) => (ROLES as readonly string[]).includes(String(f.get('role'))) ? (String(f.get('role')) as (typeof ROLES)[number]) : undefined;

/** Id of another user from the form. An admin cannot change their own role or delete themselves: no lock-out. */
const otherId = (f: FormData, me: number) => {
	const id = Number(f.get('id'));
	return id && id !== me ? id : undefined;
};

export const actions = {
	add: async ({ request }) => {
		const f = await request.formData();
		const name = String(f.get('name') ?? '').trim();
		const password = String(f.get('password') ?? '');
		const role = roleOf(f);
		const bad = badAccount(name, password) ?? (role ? undefined : 'Unknown role');
		if (bad) return fail(400, { error: bad, name });
		if (db.select({ id: user.id }).from(user).where(eq(user.name, name)).get()) return fail(400, { error: `"${name}" exists already`, name });
		db.insert(user).values({ name, role, passHash: await hashPassword(password) }).run();
		return { done: `Added ${name}.` };
	},
	role: async ({ request, locals }) => {
		const f = await request.formData();
		const id = otherId(f, locals.user!.id);
		const role = roleOf(f);
		if (!id || !role) return fail(400, { error: 'You cannot change your own role.' });
		db.update(user).set({ role }).where(eq(user.id, id)).run();
		return { done: 'Role saved.' };
	},
	// The user is logged out everywhere.
	password: async ({ request }) => {
		const f = await request.formData();
		const id = Number(f.get('id'));
		const password = String(f.get('password') ?? '');
		const bad = badAccount('x', password);
		if (bad) return fail(400, { error: bad });
		await setPassword(id, password);
		return { done: 'Password set.' };
	},
	remove: async ({ request, locals }) => {
		const id = otherId(await request.formData(), locals.user!.id);
		if (!id) return fail(400, { error: 'You cannot delete yourself.' });
		db.delete(user).where(eq(user.id, id)).run();
		return { done: 'User deleted.' };
	}
};
