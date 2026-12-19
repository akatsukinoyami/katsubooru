import type { AccountRole } from '../perms';
import { sql } from 'drizzle-orm';
import { sqliteTable, integer, real, text, primaryKey, uniqueIndex, index } from 'drizzle-orm/sqlite-core';

// g = general (safe), s = sensitive, q = questionable, e = explicit. Order = strictness.
export type Rating = 'g' | 's' | 'q' | 'e';

const now = () => new Date();

export const source = sqliteTable('source', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	kind: text('kind').$type<'danbooru' | 'gelbooru' | 'e621' | 'moebooru'>().notNull(),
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
	// The user's own score of this query (0 = none, 1–5 stars). Sorts the admin list; the worker checks more stars first.
	stars: integer('stars').notNull().default(0),
	// Bytes of our media this query finds (the worker counts it). A picture two queries find counts in both. null = not counted yet.
	bytes: integer('bytes'),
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
		lastError: text('last_error'),
		// Off = this subscription is not checked on this source (by hand, or the site refused the query).
		enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true)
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
		// Perceptual hash, 16 hex chars. null = not computed yet (worker does it).
		phash: text('phash'),
		// Variant group: the id of the group's first media (its own id = shown in search). null = not checked yet (worker).
		variantOf: integer('variant_of'),
		// Tagger model that made this media's auto_tag rows. null = not yet (worker), '' = could not (bad file).
		taggedWith: text('tagged_with'),
		createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(now)
	},
	(t) => [
		index('media_md5').on(t.md5), index('media_rating').on(t.rating), index('media_variant_of').on(t.variantOf),
		// Search orders (search.ts byIndex): the expressions must match there exactly, or SQLite sorts every media.
		index('media_size').on(t.size), index('media_mpixels').on(sql`${t.width} * ${t.height}`),
		index('media_aspect').on(sql`1.0 * ${t.width} / ${t.height}`)
	]
);

export const post = sqliteTable(
	'post',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		sourceId: integer('source_id')
			.notNull()
			.references(() => source.id, { onDelete: 'cascade' }),
		sourcePostId: integer('source_post_id').notNull(),
		// md5 the site gives for this post. After a near-duplicate merge it can differ from media.md5 (we keep the best file).
		md5: text('md5').notNull(),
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
		metaAt: integer('meta_at', { mode: 'timestamp' }),
		// Parent post id on the same site (site's parent/child link), null = none.
		parentId: integer('parent_id'),
		// When the site's pools with this post were last read. null = not yet (worker reads them).
		poolsAt: integer('pools_at', { mode: 'timestamp' })
	},
	(t) => [
		uniqueIndex('post_source_post').on(t.sourceId, t.sourcePostId),
		index('post_media').on(t.mediaId),
		index('post_parent').on(t.sourceId, t.parentId),
		index('post_md5').on(t.md5)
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

// Tags a tagger model sees in a media, with its score. Site tags are in post_tag (their site = the post's source).
// Only tags above the cut (tagger.ts) are kept. Search and tag counts use both tables.
export const autoTag = sqliteTable(
	'auto_tag',
	{
		mediaId: integer('media_id').notNull().references(() => media.id, { onDelete: 'cascade' }),
		tagId: integer('tag_id').notNull().references(() => tag.id, { onDelete: 'cascade' }),
		model: text('model').notNull(),
		score: real('score').notNull()
	},
	(t) => [primaryKey({ columns: [t.mediaId, t.tagId] }), index('auto_tag_tag').on(t.tagId)]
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
		body: text('body').notNull(),
		// Ours: read by OCR and translated (translate.ts), not from the site. "Translate again" replaces only these.
		ocr: integer('ocr', { mode: 'boolean' }).notNull().default(false),
		// A site note's text in the viewer's language (DeepSeek, "Translate notes"). Shown instead of body.
		translation: text('translation'),
		// Language of `translation` (the viewer's at the time). A note shows only to viewers of its language.
		translationLang: text('translation_lang')
	},
	(t) => [index('note_post').on(t.postId)]
);

// Our set (a comic). Like `media`: one row, it can come from pools on several sites.
export const imageSet = sqliteTable('image_set', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	title: text('title').notNull(),
	// Set by the "fetch missing pages" button; the worker downloads them and clears it.
	fetchMissing: integer('fetch_missing', { mode: 'boolean' }).notNull().default(false)
});

// One pool on one site, part of our set. Like `post` for a media.
export const setSource = sqliteTable(
	'set_source',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		setId: integer('set_id')
			.notNull()
			.references(() => imageSet.id, { onDelete: 'cascade' }),
		sourceId: integer('source_id')
			.notNull()
			.references(() => source.id, { onDelete: 'cascade' }),
		sourceSetId: integer('source_set_id').notNull(),
		title: text('title').notNull()
	},
	(t) => [uniqueIndex('set_source_site').on(t.sourceId, t.sourceSetId), index('set_source_set').on(t.setId)]
);

// The pages of one site pool, in the site's order. md5 finds our file from any site (null = site hides it).
export const setPage = sqliteTable(
	'set_page',
	{
		setSourceId: integer('set_source_id')
			.notNull()
			.references(() => setSource.id, { onDelete: 'cascade' }),
		position: integer('position').notNull(),
		sourcePostId: integer('source_post_id').notNull(),
		md5: text('md5')
	},
	(t) => [primaryKey({ columns: [t.setSourceId, t.position] }), index('set_page_md5').on(t.md5)]
);

// "`name` is another name of `target`." Both tags stay; search finds them together.
// One level only: a target is never itself an alias (aliases.ts keeps it so).
export const tagAlias = sqliteTable(
	'tag_alias',
	{
		name: text('name').primaryKey(),
		target: text('target').notNull()
	},
	(t) => [index('tag_alias_target').on(t.target)]
);

// Alias suggestions the user said no to. a < b, so each pair is stored once.
export const tagAliasReject = sqliteTable(
	'tag_alias_reject',
	{ a: text('a').notNull(), b: text('b').notNull() },
	(t) => [primaryKey({ columns: [t.a, t.b] })]
);

// What the worker printed, for the admin log page. The worker keeps the last LOG_KEEP lines.
export const log = sqliteTable(
	'log',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		at: integer('at', { mode: 'timestamp' }).notNull().$defaultFn(now),
		level: text('level').$type<'info' | 'error'>().notNull(),
		text: text('text').notNull()
	},
	(t) => [index('log_level').on(t.level)]
);

// Accounts. The first one is made on /login and is owner; an admin makes the others on /admin/users.
export const user = sqliteTable('user', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	name: text('name').notNull().unique(),
	// Bun.password (argon2id), never the password itself.
	passHash: text('pass_hash').notNull(),
	role: text('role').$type<AccountRole>().notNull().default('user'),
	// Blacklisted tags, space-separated. Anonymous users keep theirs in a cookie.
	blacklist: text('blacklist').notNull().default(''),
	createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(now)
});

// A login. id = sha256 of the cookie token, so a copy of the DB cannot log in.
export const session = sqliteTable(
	'session',
	{
		id: text('id').primaryKey(),
		userId: integer('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
		expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull()
	},
	(t) => [index('session_user').on(t.userId)]
);
