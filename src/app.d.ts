// See https://svelte.dev/docs/kit/types#app.d.ts
import type { Role } from '#lib/server/perms.ts';
import type { Lang } from '#lib/i18n.ts';

declare global {
	namespace App {
		interface Locals {
			role: Role;
			user: { id: number; name: string } | undefined;
			blacklist: string[];
			lang: Lang;
		}
	}
}

export {};
