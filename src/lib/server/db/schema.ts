import { sqliteTable, integer, text, primaryKey, uniqueIndex, index } from 'drizzle-orm/sqlite-core';

// g = general (safe), s = sensitive, q = questionable, e = explicit. Order = strictness.
export type Rating = 'g' | 's' | 'q' | 'e';

const now = () => new Date();

export const source = sqliteTable('source', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	kind: text('kind').$type<'danbooru' | 'gelbooru'>().notNull(),
	name: text('name').notNull(),
	baseUrl: text('base_url').notNull(),
	enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
	apiUser: text('api_user'),
	apiKey: text('api_key')
});

export const subscription = sqliteTable('subscription', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	query: text('query').notNull().unique(),
	enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
	createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(now)
});

// Progress of one subscription on one source. lastCheckAt = null means "check now".
export const subState = sqliteTable(
	'sub_state',
	{
		subscriptionId: integer('subscription_id')
			.notNull()
			.references(() => subscription.id, { onDelete: 'cascade' }),
		sourceId: integer('source_id')
			.notNull()
			.references(() => source.id, { onDelete: 'cascade' }),
		maxSeenId: integer('max_seen_id').notNull().default(0),
		lastCheckAt: integer('last_check_at', { mode: 'timestamp' }),
		lastError: text('last_error')
	},
	(t) => [primaryKey({ columns: [t.subscriptionId, t.sourceId] })]
);

// One file on disk. Path = data/media/<sha256[0:2]>/<sha256[2:4]>/<sha256>.<ext>
export const media = sqliteTable(
	'media',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		sha256: text('sha256').notNull().unique(),
		md5: text('md5').notNull(),
		ext: text('ext').notNull(),
		width: integer('width').notNull(),
		height: integer('height').notNull(),
		size: integer('size').notNull(),
		rating: text('rating').$type<Rating>().notNull(),
		// Set by admin "re-download missing files"; the worker downloads the file again and clears it.
		needsRepair: integer('needs_repair', { mode: 'boolean' }).notNull().default(false),
		createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(now)
	},
	(t) => [index('media_md5').on(t.md5), index('media_rating').on(t.rating)]
);

export const post = sqliteTable(
	'post',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		sourceId: integer('source_id')
			.notNull()
			.references(() => source.id, { onDelete: 'cascade' }),
		sourcePostId: integer('source_post_id').notNull(),
		mediaId: integer('media_id')
			.notNull()
			.references(() => media.id, { onDelete: 'cascade' }),
		rating: text('rating').$type<Rating>().notNull(),
		score: integer('score'),
		// Link to the artist's page (e.g. pixiv.net/artworks/N), else the raw source the site gives.
		artistUrl: text('artist_url'),
		postedAt: integer('posted_at', { mode: 'timestamp' }),
		// Artist's commentary: original text and the site's translation (empty = none).
		commentTitle: text('comment_title'),
		commentBody: text('comment_body'),
		commentTitleEn: text('comment_title_en'),
		commentBodyEn: text('comment_body_en'),
		// When commentary and notes were last read from the site. null = never (worker backfills).
		metaAt: integer('meta_at', { mode: 'timestamp' })
	},
	(t) => [
		uniqueIndex('post_source_post').on(t.sourceId, t.sourcePostId),
		index('post_media').on(t.mediaId)
	]
);

export const tag = sqliteTable(
	'tag',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		name: text('name').notNull().unique(),
		type: text('type').notNull().default('general'),
		// Kept up to date by the worker after each run.
		mediaCount: integer('media_count').notNull().default(0),
		safeCount: integer('safe_count').notNull().default(0)
	},
	(t) => [index('tag_media_count').on(t.mediaCount)]
);

export const postTag = sqliteTable(
	'post_tag',
	{
		postId: integer('post_id')
			.notNull()
			.references(() => post.id, { onDelete: 'cascade' }),
		tagId: integer('tag_id')
			.notNull()
			.references(() => tag.id, { onDelete: 'cascade' })
	},
	(t) => [primaryKey({ columns: [t.postId, t.tagId] }), index('post_tag_tag').on(t.tagId)]
);

// Translation boxes on the image. x/y/width/height are in pixels of the full image.
export const note = sqliteTable(
	'note',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		postId: integer('post_id')
			.notNull()
			.references(() => post.id, { onDelete: 'cascade' }),
		x: integer('x').notNull(),
		y: integer('y').notNull(),
		width: integer('width').notNull(),
		height: integer('height').notNull(),
		body: text('body').notNull()
	},
	(t) => [index('note_post').on(t.postId)]
);
