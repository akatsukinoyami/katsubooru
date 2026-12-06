import { fail } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { addAlias, aliasSuggestions, rejectSuggestion } from '#lib/server/aliases.ts';
import { db, schema } from '#lib/server/db/index.ts';
import { msg } from '#lib/i18n.ts';

const { tagAlias } = schema;

export const load = () => ({
	title: msg('Tags'),
	aliases: db.select().from(tagAlias).orderBy(tagAlias.target, tagAlias.name).all(),
	suggestions: aliasSuggestions()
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
	reject: async ({ request }) => {
		const f = await request.formData();
		rejectSuggestion(String(f.get('name')), String(f.get('target')));
	},
	remove: async ({ request }) => {
		db.delete(tagAlias).where(eq(tagAlias.name, String((await request.formData()).get('name')))).run();
	}
};
