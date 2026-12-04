import { eq, inArray, sql } from 'drizzle-orm';
import { db, schema } from '#lib/server/db/index.ts';
import { viewableMedia } from '#lib/server/media.ts';
import { can } from '#lib/server/perms.ts';
import { ADAPTERS } from '#lib/server/sources/index.ts';
import { noteText } from '#lib/text.ts';

const { post, source, note } = schema;

export const load = ({ params, locals }) => {
	const media = viewableMedia(params.id, locals);
	const rows = db
		.select({ post, src: source })
		.from(post)
		.innerJoin(source, eq(source.id, post.sourceId))
		.where(eq(post.mediaId, media.id))
		.all();
	const posts = rows.map(({ post, src }) => ({ site: src.name, url: ADAPTERS[src.kind].postUrl(src, post.sourcePostId), artistUrl: post.artistUrl }));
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
	return { media, posts, tags, commentary, notes };
};
