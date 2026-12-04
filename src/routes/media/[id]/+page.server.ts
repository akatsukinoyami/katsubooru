import { eq, inArray, sql } from 'drizzle-orm';
import { db, schema } from '#lib/server/db/index.ts';
import { viewableMedia } from '#lib/server/media.ts';
import { can } from '#lib/server/perms.ts';
import { ADAPTERS } from '#lib/server/sources/index.ts';
import { setItems, setsOfMedia, variantsOf } from '#lib/server/sets.ts';
import { BLACKLIST_COOKIE, parseBlacklist } from '#lib/query.ts';
import { noteText } from '#lib/text.ts';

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
		? db.select({ x: note.x, y: note.y, width: note.width, height: note.height, body: note.body }).from(note)
			.where(inArray(note.postId, rows.map((r) => r.post.id))).all().map((n) => ({ ...n, body: noteText(n.body) }))
		: [];
	const tags = db.all<{ name: string; type: string; count: number }>(sql`
		SELECT DISTINCT t.name, t.type, ${can(locals, 'media.unsafe') ? sql`t.media_count` : sql`t.safe_count`} AS count FROM tag t
		JOIN post_tag pt ON pt.tag_id = t.id JOIN post p ON p.id = pt.post_id
		WHERE p.media_id = ${media.id} ORDER BY t.type, t.name`);
	const unsafe = can(locals, 'media.unsafe');
	const blacklist = parseBlacklist(cookies.get(BLACKLIST_COOKIE));
	const inSets = new Set<number | null>();
	const sets = setsOfMedia(media.id).flatMap((s) => {
		const items = setItems(s.id, unsafe, blacklist);
		for (const i of items) inSets.add(i.mediaId);
		const at = items.findIndex((i) => i.mediaId === media.id);
		if (at < 0) return [];
		const okBefore = items.slice(0, at).filter((i) => i.state === 'ok');
		return [{
			id: s.id, title: s.title, page: at + 1, total: items.length, queued: !!s.fetchMissing,
			missing: items.filter((i) => i.state === 'missing').length,
			prev: okBefore.at(-1)?.mediaId, next: items.slice(at + 1).find((i) => i.state === 'ok')?.mediaId
		}];
	});
	// CG comics: pages share one background, so pHash finds them "close". A page of the same set is not a variant.
	const { variants, related } = variantsOf(media, unsafe, blacklist);
	return {
		media, sources, tags, commentary, notes, sets,
		variants: variants.filter((id) => !inSets.has(id)), related: related.filter((id) => !inSets.has(id)),
		canFetch: can(locals, 'admin.subscriptions')
	};
};
