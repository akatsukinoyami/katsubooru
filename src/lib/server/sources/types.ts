import type { Rating } from '../db/schema';

/** A post as one site reports it, already mapped to our fields. */
export type SitePost = {
	id: number;
	md5: string;
	fileUrl: string;
	ext: string;
	width: number;
	height: number;
	size: number;
	rating: Rating;
	score: number | null;
	artistUrl: string | null;
	postedAt: Date | null;
	/** Parent post id on the same site (variants, or related pictures). */
	parentId: number | null;
	tags: { name: string; type: string }[];
	/** Commentary and notes. Undefined = this site does not give them (we keep what we have). */
	meta?: SiteMeta;
};

export type SiteMeta = {
	commentary: { title: string; body: string; titleEn: string; bodyEn: string } | null;
	notes: { x: number; y: number; width: number; height: number; body: string }[];
};

export type SourceRow = {
	id: number;
	kind: 'danbooru' | 'gelbooru' | 'e621';
	baseUrl: string;
	apiUser: string | null;
	apiKey: string | null;
};

export type Adapter = {
	/** Pause between requests to this site, from the site's API rules (see docs/sources/). */
	minIntervalMs: number;
	/** What the admin types into "API user": sites differ (login name vs numeric id). */
	apiUserLabel: string;
	/** Extra request headers, e.g. auth and a User-Agent the site asks for. */
	headers(src: SourceRow): Record<string, string>;
	/** Link to the post page on the site. */
	postUrl(src: SourceRow, postId: number): string;
	/**
	 * Posts with id > afterId, at most one page. Empty = nothing new.
	 * `lastId` is the highest id the site returned, also for posts we skip (no file).
	 */
	fetchAfter(src: SourceRow, query: string, afterId: number): Promise<{ posts: SitePost[]; lastId: number }>;
	/** Search queries that return these post ids. Used to backfill meta. */
	idsQueries?(ids: number[]): string[];
	/** Pools that hold any of these post ids, with all their pages in order. */
	pools?(src: SourceRow, postIds: number[]): Promise<SitePool[]>;
	/** Link to the pool page on the site. */
	poolUrl?(src: SourceRow, poolId: number): string;
};

/** Start of lastError when a site refuses a query for its tag count. The worker then skips that pair. */
export const TOO_MANY_TAGS = 'Too many tags for this site';

export type SitePool = { id: number; title: string; postIds: number[] };
