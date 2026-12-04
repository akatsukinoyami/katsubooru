import { eq, sql } from 'drizzle-orm';
import { db, schema } from '#lib/server/db/index.ts';
import { viewableMedia } from '#lib/server/media.ts';
import { can } from '#lib/server/perms.ts';
import { ADAPTERS } from '#lib/server/sources/index.ts';

const { post, source } = schema;

export const load = ({ params, locals }) => {
	const media = viewableMedia(params.id, locals);
	const posts = db
		.select({ post, src: source })
		.from(post)
		.innerJoin(source, eq(source.id, post.sourceId))
		.where(eq(post.mediaId, media.id))
		.all()
		.map(({ post, src }) => ({ site: src.name, url: ADAPTERS[src.kind].postUrl(src, post.sourcePostId), artistUrl: post.artistUrl }));
	const tags = db.all<{ name: string; type: string; count: number }>(sql`
		SELECT DISTINCT t.name, t.type, ${can(locals, 'media.unsafe') ? sql`t.media_count` : sql`t.safe_count`} AS count FROM tag t
		JOIN post_tag pt ON pt.tag_id = t.id JOIN post p ON p.id = pt.post_id
		WHERE p.media_id = ${media.id} ORDER BY t.type, t.name`);
	return { media, posts, tags };
};
