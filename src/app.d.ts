// See https://svelte.dev/docs/kit/types#app.d.ts
import type { Role } from '#lib/server/perms.ts';

declare global {
	namespace App {
		interface Locals {
			role: Role;
			user: { id: number; name: string } | undefined;
			blacklist: string[];
		}
	}
}

export {};
