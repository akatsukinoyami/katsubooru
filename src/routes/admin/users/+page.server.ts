import { fail } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { badAccount, hashPassword, setPassword } from '#lib/server/auth.ts';
import { db, schema } from '#lib/server/db/index.ts';
import { canManage, ROLES, type AccountRole } from '#lib/server/perms.ts';
import { msg } from '#lib/i18n.ts';

// The page needs 'users.manage' (hooks.server.ts). Accounts of admins and owners also need 'admins.manage' (canManage).
const { user } = schema;

export const load = ({ locals }) => ({
	title: msg('Users'),
	users: db.select({ id: user.id, name: user.name, role: user.role, createdAt: user.createdAt }).from(user).orderBy(user.name).all()
		.map((u) => ({ ...u, editable: u.id !== locals.user!.id && canManage(locals, u.role) })),
	me: locals.user!.id,
	// Roles this viewer may give.
	roles: ROLES.filter((r) => canManage(locals, r))
});

const roleOf = (f: FormData) => ROLES.find((r) => r === f.get('role'));

/**
 * The account from the form, when the viewer may change it.
 * Not their own (no lock-out by mistake), and only roles they may manage.
 */
function target(f: FormData, locals: App.Locals) {
	const u = db.select({ id: user.id, role: user.role }).from(user).where(eq(user.id, Number(f.get('id')) || 0)).get();
	if (u && u.id !== locals.user!.id && canManage(locals, u.role)) return u;
}

const forbidden = () => fail(403, { error: msg('You may not change this account.') });

export const actions = {
	add: async ({ request, locals }) => {
		const f = await request.formData();
		const name = String(f.get('name') ?? '').trim();
		const password = String(f.get('password') ?? '');
		const role = roleOf(f);
		const bad = badAccount(name, password) ?? (role ? undefined : 'Unknown role');
		if (bad) return fail(400, { error: bad, name });
		if (!canManage(locals, role!)) return fail(403, { error: msg('You may not make {role} accounts.'), vars: { role: role! }, name });
		if (db.select({ id: user.id }).from(user).where(eq(user.name, name)).get()) return fail(400, { error: msg('"{name}" exists already'), vars: { name }, name });
		// Two adds at once both pass the check above: the unique name decides.
		const added = db.insert(user).values({ name, role, passHash: await hashPassword(password) }).onConflictDoNothing().returning({ id: user.id }).get();
		if (!added) return fail(400, { error: msg('"{name}" exists already'), vars: { name }, name });
		return { done: msg('Added {name}.'), vars: { name } };
	},
	role: async ({ request, locals }) => {
		const f = await request.formData();
		const u = target(f, locals);
		const role: AccountRole | undefined = roleOf(f);
		if (!u || !role || !canManage(locals, role)) return forbidden();
		db.update(user).set({ role }).where(eq(user.id, u.id)).run();
		return { done: msg('Role saved.') };
	},
	// The user is logged out everywhere. Your own password: on /settings.
	password: async ({ request, locals }) => {
		const f = await request.formData();
		const u = target(f, locals);
		if (!u) return forbidden();
		const password = String(f.get('password') ?? '');
		const bad = badAccount('x', password);
		if (bad) return fail(400, { error: bad });
		await setPassword(u.id, password);
		return { done: msg('Password set.') };
	},
	remove: async ({ request, locals }) => {
		const u = target(await request.formData(), locals);
		if (!u) return forbidden();
		db.delete(user).where(eq(user.id, u.id)).run();
		return { done: msg('User deleted.') };
	}
};
