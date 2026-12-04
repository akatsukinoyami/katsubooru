import { createHmac, timingSafeEqual } from 'node:crypto';
import { ADMIN_PASSWORD } from './config';
import type { Role } from './perms';

export const SESSION_COOKIE = 'session';

// shortcut: one shared password, stateless cookie. Changing ADMIN_PASSWORD logs everyone out.
// Upgrade when user accounts come (see PLAN.md, user roles).
const token = () => createHmac('sha256', ADMIN_PASSWORD).update('admin-session').digest('hex');

const same = (a: string, b: string) =>
	a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const checkPassword = (p: string) => ADMIN_PASSWORD !== '' && same(p, ADMIN_PASSWORD);
export const sessionToken = () => token();
export const roleFromCookie = (c: string | undefined): Role =>
	ADMIN_PASSWORD !== '' && c !== undefined && same(c, token()) ? 'admin' : 'anon';
