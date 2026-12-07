import { error, fail, redirect } from '@sveltejs/kit';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { db, schema } from '#lib/server/db/index.ts';
import { viewableMedia } from '#lib/server/media.ts';
import { can, need } from '#lib/server/perms.ts';
import { ADAPTERS } from '#lib/server/sources/index.ts';
import { makeSet, setItems, setsOfMedia, variantsOf } from '#lib/server/sets.ts';
import { AUTO_TRANSLATE_COOKIE, NOTES_COOKIE, noteText, parseNotesMode } from '#lib/text.ts';
import { TAGGER_URL } from '#lib/server/config.ts';
import { retagMedia } from '#lib/server/tagger.ts';
import { canTranslate, translateMedia, translateNotes } from '#lib/server/translate.ts';
import { DEEPSEEK_API_KEY } from '#lib/server/config.ts';
import { msg } from '#lib/i18n.ts';
import { jobOf, startJob } from '#lib/server/jobs.ts';

const { post, source, note } = schema;

export const load = ({ params, locals, cookies }) => {
	const media = viewableMedia(params.id, locals);
	const rows = db
		.select({ post, src: source })
		.from(post)
		.innerJoin(source, eq(source.id, post.sourceId))
		.where(eq(post.mediaId, media.id))
		.all();
	// Booru posts first, then the artist pages they link to. The same artist page from two sites is shown once.
	const sources = [
		...rows.map(({ post, src }) => ({ site: src.name, id: String(post.sourcePostId), url: ADAPTERS[src.kind].postUrl(src, post.sourcePostId) })),
		// Keyed by site + id, so http/https or www variants of one link count once.
		...new Map(rows.filter((r) => r.post.artistUrl).map(({ post: { artistUrl: url } }) => {
			const u = URL.parse(url!);
			const a = { site: u?.hostname.replace(/^www\./, '') ?? 'original', id: u?.pathname.split('/').filter(Boolean).at(-1) ?? url!, url: url! };
			return [`${a.site} ${a.id}`, a];
		})).values()
	];
	// Same file on two sites often has the same commentary: show it once.
	const commentary = [...new Map(rows.filter((r) => r.post.commentTitle || r.post.commentBody).map(({ post: p }) => [
		`${p.commentTitle}\n${p.commentBody}`,
		{ title: p.commentTitle, body: p.commentBody, titleEn: p.commentTitleEn, bodyEn: p.commentBodyEn }
	])).values()];
	const notes = rows.length
		? db.select({ id: note.id, ocr: note.ocr, translation: note.translation, translationLang: note.translationLang, x: note.x, y: note.y, width: note.width, height: note.height, body: note.body }).from(note)
			.where(inArray(note.postId, rows.map((r) => r.post.id))).all().map(({ translationLang, ...n }) => {
				// English and Russian notes are apart: a translation made for the other language is not shown.
				// inLang: the note can be read in the viewer's language. shortcut: site notes are taken as English (Danbooru & co).
				const translation = translationLang === locals.lang ? n.translation : null;
				return { ...n, translation, translated: !!translation, inLang: !!translation || (!n.ocr && locals.lang === 'en'), body: noteText(n.body) };
			})
		: [];
	// Where each tag comes from: the sites, or a model with its score.
	const tags = db.all<{ name: string; type: string; count: number; sources: string; site: number }>(sql`
		SELECT t.name, t.type, ${can(locals, 'media.unsafe') ? sql`t.media_count` : sql`t.safe_count`} AS count,
			group_concat(x.src, ', ') AS sources, max(x.site) AS site
		FROM (
			SELECT DISTINCT pt.tag_id, s.name AS src, 1 AS site FROM post p JOIN post_tag pt ON pt.post_id = p.id JOIN source s ON s.id = p.source_id
			WHERE p.media_id = ${media.id}
			UNION ALL SELECT tag_id, model || ' ' || printf('%.2f', score), 0 FROM auto_tag WHERE media_id = ${media.id}
		) x JOIN tag t ON t.id = x.tag_id
		GROUP BY t.id ORDER BY t.type, t.name`);
	const unsafe = can(locals, 'media.unsafe');
	const blacklist = locals.blacklist;
	const inSets = new Set<number | null>();
	const sets = setsOfMedia(media.id).flatMap((s) => {
		const items = setItems(s.id, unsafe, blacklist);
		for (const i of items) inSets.add(i.mediaId);
		const at = items.findIndex((i) => i.mediaId === media.id);
		if (at < 0) return [];
		return [{
			id: s.id, title: s.title, page: at + 1, total: items.length, queued: !!s.fetchMissing,
			missing: items.filter((i) => i.state === 'missing').length,
			ids: items.flatMap((i) => (i.state === 'ok' && i.mediaId ? [i.mediaId] : []))
		}];
	});
	// CG comics: pages share one background, so pHash finds them "close". A page of the same set is not a variant.
	const variants = variantsOf(media, unsafe, blacklist);
	return {
		title: msg('Media {id}'),
		titleVars: { id: media.id },
		media, sources, tags, commentary, notes, sets, notesMode: parseNotesMode(cookies.get(NOTES_COOKIE)),
		variants: keep(variants, media.id, inSets),
		canFetch: can(locals, 'sets.edit'),
		canEditNotes: can(locals, 'notes.edit'),
		canSuggest: !!TAGGER_URL && can(locals, 'media.retag'),
		canTranslate: canTranslate(media.ext) && can(locals, 'notes.edit'),
		canTranslateNotes: !!DEEPSEEK_API_KEY && can(locals, 'notes.edit'),
		autoTranslate: cookies.get(AUTO_TRANSLATE_COOKIE) === '1',
		job: jobOf(media.id)
	};
};

/** Drops pages of this media's sets (shown in the set list). This media stays; alone it is no list. */
function keep(ids: number[], self: number, inSets: Set<number | null>) {
	const left = ids.filter((id) => id === self || !inSets.has(id));
	return left.length > 1 ? left : [];
}

export const actions = {
	// New place and size of translation notes, in pixels of the full image. Fields repeat once per note.
	// shortcut: a later read of the site notes (saveMeta) would undo this; today it runs only for posts never read.
	note: async ({ params, locals, request }) => {
		need(locals, 'notes.edit');
		const m = viewableMedia(params.id, locals);
		const f = await request.formData();
		const [ids, xs, ys, ws, hs] = ['id', 'x', 'y', 'width', 'height'].map((k) => f.getAll(k).map((v) => Math.round(Number(v))));
		if (!ids.length || [xs, ys, ws, hs].some((a) => a.length !== ids.length) || ![ids, xs, ys, ws, hs].flat().every(Number.isFinite))
			return fail(400, { error: msg('Bad note box') });
		const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
		const posts = db.select({ id: post.id }).from(post).where(eq(post.mediaId, m.id));
		db.transaction((tx) => ids.forEach((id, i) => {
			const width = clamp(ws[i], 1, m.width), height = clamp(hs[i], 1, m.height);
			const box = { width, height, x: clamp(xs[i], 0, m.width - width), y: clamp(ys[i], 0, m.height - height) };
			// Only notes of this media: the ids come from the browser. One wrong id saves nothing.
			if (!tx.update(note).set(box).where(and(eq(note.id, id), inArray(note.postId, posts))).returning({ id: note.id }).get()) error(404, 'Not found');
		}), { behavior: 'immediate' });
		return { noteSaved: true };
	},
	// OCR + DeepSeek: seconds to minutes, so in the background (jobs.ts). Replaces our earlier translation, site notes stay.
	translate: ({ params, locals }) => {
		need(locals, 'notes.edit');
		const m = viewableMedia(params.id, locals);
		if (!canTranslate(m.ext)) error(404, 'Not found');
		if (!startJob(m.id, 'translate', () => translateMedia(m, locals.lang))) return fail(409, { busy: true });
	},
	autoTranslate: ({ cookies, url }) => {
		const on = cookies.get(AUTO_TRANSLATE_COOKIE) !== '1';
		cookies.set(AUTO_TRANSLATE_COOKIE, on ? '1' : '0', { path: '/', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: 60 * 60 * 24 * 365 });
	},
	translateNotes: ({ params, locals }) => {
		if (!DEEPSEEK_API_KEY) error(404, 'Not found');
		need(locals, 'notes.edit');
		const m = viewableMedia(params.id, locals);
		if (!startJob(m.id, 'translateNotes', () => translateNotes(m.id, locals.lang))) return fail(409, { busy: true });
	},
	// Model tags for this media again, now (e.g. the file was fixed). Saved like the worker does.
	// In the background (jobs.ts): a big video on the NAS takes minutes.
	retag: ({ params, locals }) => {
		if (!TAGGER_URL) error(404, 'Not found');
		need(locals, 'media.retag');
		const m = viewableMedia(params.id, locals);
		if (!startJob(m.id, 'retag', () => retagMedia(m))) return fail(409, { busy: true });
	},
	// The whole variant group (every rating, no blacklist) becomes one set, in the list order.
	makeSet: async ({ params, locals, request }) => {
		need(locals, 'sets.edit');
		const title = String((await request.formData()).get('title') ?? '').trim();
		if (!title) return fail(400, { error: msg('Title is empty') });
		const ids = variantsOf(viewableMedia(params.id, locals), true, []);
		if (ids.length < 2) return fail(400, { error: msg('No variants to make a set of') });
		redirect(303, `/sets/${makeSet(title, ids)}`);
	}
};
