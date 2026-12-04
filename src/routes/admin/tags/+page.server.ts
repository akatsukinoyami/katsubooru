import { fail } from '@sveltejs/kit';
import { and, eq, sql } from 'drizzle-orm';
import { normTag } from '#lib/query.ts';
import { mergeTags } from '#lib/server/aliases.ts';
import { db, schema } from '#lib/server/db/index.ts';

const { tag, tagAlias } = schema;

export const load = () => ({
	aliases: db.all<{ sourceId: number; source: string; name: string; tag: string }>(sql`
		SELECT a.source_id AS sourceId, s.name AS source, a.name, t.name AS tag
		FROM tag_alias a JOIN source s ON s.id = a.source_id JOIN tag t ON t.id = a.tag_id ORDER BY t.name, s.name`)
});

const idOf = (name: string) => db.select({ id: tag.id }).from(tag).where(eq(tag.name, normTag(name))).get()?.id;

export const actions = {
	merge: async ({ request }) => {
		const f = await request.formData();
		const from = String(f.get('from') ?? '').trim(), into = String(f.get('into') ?? '').trim();
		const a = idOf(from), b = idOf(into);
		if (!a || !b) return fail(400, { error: `No tag named "${a ? into : from}"` });
		if (a === b) return fail(400, { error: 'Pick two different tags' });
		mergeTags(a, b);
		return { done: `Merged ${normTag(from)} into ${normTag(into)}.` };
	},
	// Only stops new posts and queries from using it. Posts already merged stay on the tag.
	removeAlias: async ({ request }) => {
		const f = await request.formData();
		db.delete(tagAlias).where(and(eq(tagAlias.sourceId, Number(f.get('source'))), eq(tagAlias.name, String(f.get('name'))))).run();
	}
};
