import { expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { checkLogin, endSession, hasUsers, makeFirstOwner, sessionUser, setPassword, startSession } from './auth';
import { db, schema } from './db';
import { can, canManage } from './perms';

test('first account is owner, only once; sessions log in and out; a new password ends other sessions', async () => {
	expect(hasUsers()).toBe(false);
	const id = (await makeFirstOwner('boss', 'password1'))!;
	expect(id).toBeNumber();
	expect(await makeFirstOwner('second', 'password2')).toBeUndefined();

	expect(await checkLogin('boss', 'wrong-pass')).toBeUndefined();
	expect(await checkLogin('boss', 'password1')).toBe(id);

	const a = startSession(id);
	const b = startSession(id);
	const u = sessionUser(a)!;
	expect(u.role).toBe('owner');
	expect(can({ role: u.role }, 'maintenance')).toBe(true);
	expect(sessionUser('not-a-token')).toBeUndefined();

	await setPassword(id, 'password3', a);
	expect(sessionUser(a)?.id).toBe(id);
	expect(sessionUser(b)).toBeUndefined();
	expect(await checkLogin('boss', 'password3')).toBe(id);

	endSession(a);
	expect(sessionUser(a)).toBeUndefined();

	// An old session is not a login.
	const c = startSession(id);
	db.update(schema.session).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(schema.session.userId, id)).run();
	expect(sessionUser(c)).toBeUndefined();
});

test('a user sees unsafe media but no admin action', () => {
	expect(can({ role: 'user' }, 'media.unsafe')).toBe(true);
	for (const p of ['maintenance', 'sources.edit', 'subs.check', 'media.retag', 'sets.edit', 'users.manage'] as const) expect(can({ role: 'user' }, p)).toBe(false);
	expect(can({ role: 'anon' }, 'media.unsafe')).toBe(false);
});

test('an admin manages users but not admins; an owner manages both', () => {
	expect(canManage({ role: 'admin' }, 'user')).toBe(true);
	expect(canManage({ role: 'admin' }, 'admin')).toBe(false);
	expect(canManage({ role: 'admin' }, 'owner')).toBe(false);
	expect(canManage({ role: 'owner' }, 'admin')).toBe(true);
	expect(canManage({ role: 'user' }, 'user')).toBe(false);
});
