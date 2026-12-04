import { fail } from '@sveltejs/kit';
import { and, eq, like } from 'drizzle-orm';
import { db, schema } from '#lib/server/db/index.ts';
import { ADAPTERS } from '#lib/server/sources/index.ts';
import { TOO_MANY_TAGS } from '#lib/server/sources/types.ts';

const { source } = schema;

export const load = () => ({
	// API keys never go to the browser, only whether one is set.
	sources: db.select().from(source).all().map(({ apiKey, ...s }) => ({ ...s, hasKey: !!apiKey })),
	kinds: Object.keys(ADAPTERS),
	userLabels: Object.fromEntries(Object.entries(ADAPTERS).map(([k, a]) => [k, a.apiUserLabel]))
});

function readForm(f: FormData) {
	const kind = String(f.get('kind'));
	const baseUrl = String(f.get('baseUrl') ?? '').trim();
	if (!(kind in ADAPTERS)) return { error: 'Unknown kind' } as const;
	if (!URL.canParse(baseUrl) || !/^https?:/.test(baseUrl)) return { error: 'Bad URL' } as const;
	return {
		values: {
			kind: kind as keyof typeof ADAPTERS,
			name: String(f.get('name') ?? '').trim() || kind,
			baseUrl,
			apiUser: String(f.get('apiUser') ?? '').trim() || null,
			enabled: f.get('enabled') === 'on'
		}
	} as const;
}

export const actions = {
	save: async ({ request }) => {
		const f = await request.formData();
		const r = readForm(f);
		if ('error' in r) return fail(400, { error: r.error });
		const id = Number(f.get('id'));
		const key = String(f.get('apiKey') ?? '').trim();
		// Empty key field = keep the stored key. "clearKey" removes it.
		const apiKey = f.get('clearKey') === 'on' ? { apiKey: null } : key ? { apiKey: key } : {};
		if (id) db.update(source).set({ ...r.values, ...apiKey }).where(eq(source.id, id)).run();
		else db.insert(source).values({ ...r.values, ...apiKey }).run();
		// A new key or account can have a higher tag limit: try the skipped queries again.
		if (id) db.update(schema.subState).set({ lastError: null, lastCheckAt: null })
			.where(and(eq(schema.subState.sourceId, id), like(schema.subState.lastError, `${TOO_MANY_TAGS}%`))).run();
	},
	remove: async ({ request }) => {
		db.delete(source).where(eq(source.id, Number((await request.formData()).get('id')))).run();
	}
};
