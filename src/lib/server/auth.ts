import { randomBytes, timingSafeEqual } from 'node:crypto';
import { and, eq, gt, lt, ne } from 'drizzle-orm';
import { ADMIN_PASSWORD } from './config';
import { db, schema } from './db';
import type { AccountRole } from './perms';
import { msg } from '#lib/i18n.ts';

const { user, session } = schema;

export const SESSION_COOKIE = 'session';
export const SESSION_DAYS = 30;
const MIN_PASSWORD = 8;

const sha256 = (s: string) => new Bun.CryptoHasher('sha256').update(s).digest('hex');

export type SessionUser = { id: number; name: string; role: AccountRole; blacklist: string };

/** Error text for a bad name or password, else undefined. */
export function badAccount(name: string, password: string) {
	if (!/^[\w.-]{1,32}$/.test(name)) return msg('Name: 1–32 letters, digits, _ . -');
	if (password.length < MIN_PASSWORD) return msg('Password: at least 8 characters');
}

export const hashPassword = (p: string) => Bun.password.hash(p);
const dummyHash = hashPassword(randomBytes(16).toString('hex'));

export const hasUsers = () => !!db.select({ id: user.id }).from(user).limit(1).get();

/** ADMIN_PASSWORD from .env guards making the first account. Empty = no one can make it. */
export const setupKeyOk = (k: string) =>
	ADMIN_PASSWORD !== '' && timingSafeEqual(Buffer.from(sha256(k), 'hex'), Buffer.from(sha256(ADMIN_PASSWORD), 'hex'));

/** The first account, as owner. undefined when an account already exists (two tabs at the same time). */
export async function makeFirstOwner(name: string, password: string) {
	const passHash = await hashPassword(password);
	return db.transaction((tx) => {
		if (tx.select({ id: user.id }).from(user).limit(1).get()) return;
		return tx.insert(user).values({ name, passHash, role: 'owner' }).returning({ id: user.id }).get().id;
	}, { behavior: 'immediate' });
}

/** User id when name and password match. */
export async function checkLogin(name: string, password: string) {
	const u = db.select().from(user).where(eq(user.name, name)).get();
	// shortcut: no limit on tries. Argon2 makes each try slow; add a limit if the site is open to the internet.
	// An unknown name costs the same verify, so the answer time does not tell which names exist.
	if (await Bun.password.verify(password, u?.passHash ?? (await dummyHash))) return u?.id;
}

/** New session for the user. Returns the cookie token. */
export function startSession(userId: number) {
	const token = randomBytes(32).toString('hex');
	db.delete(session).where(lt(session.expiresAt, new Date())).run();
	db.insert(session).values({ id: sha256(token), userId, expiresAt: new Date(Date.now() + SESSION_DAYS * 86400_000) }).run();
	return token;
}

export function sessionUser(token: string | undefined): SessionUser | undefined {
	if (!token) return;
	return db.select({ id: user.id, name: user.name, role: user.role, blacklist: user.blacklist })
		.from(session).innerJoin(user, eq(user.id, session.userId))
		.where(and(eq(session.id, sha256(token)), gt(session.expiresAt, new Date()))).get();
}

export function endSession(token: string | undefined) {
	if (token) db.delete(session).where(eq(session.id, sha256(token))).run();
}

/** New password. All sessions of the user end, except `keep` (the one that changed it). */
export async function setPassword(userId: number, password: string, keep?: string) {
	const passHash = await hashPassword(password);
	db.transaction((tx) => {
		tx.update(user).set({ passHash }).where(eq(user.id, userId)).run();
		tx.delete(session).where(and(eq(session.userId, userId), ne(session.id, keep ? sha256(keep) : ''))).run();
	}, { behavior: 'immediate' });
}
