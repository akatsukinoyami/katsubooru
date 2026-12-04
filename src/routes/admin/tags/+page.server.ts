import { fail } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { addAlias } from '#lib/server/aliases.ts';
import { db, schema } from '#lib/server/db/index.ts';

const { tagAlias } = schema;

export const load = () => ({
	aliases: db.select().from(tagAlias).orderBy(tagAlias.target, tagAlias.name).all()
});

export const actions = {
	add: async ({ request }) => {
		const f = await request.formData();
		try {
			addAlias(String(f.get('name') ?? ''), String(f.get('target') ?? ''));
		} catch (e) {
			return fail(400, { error: (e as Error).message });
		}
	},
	remove: async ({ request }) => {
		db.delete(tagAlias).where(eq(tagAlias.name, String((await request.formData()).get('name')))).run();
	}
};
