# Moebooru (yande.re, konachan.com)

Adapter: `src/lib/server/sources/moebooru.ts`, kind `moebooru`. Base URL `https://yande.re` or
`https://konachan.com` (`https://konachan.net` = safe-only copy).

Docs: https://yande.re/help/api (same API on Konachan).

Notes taken 2026-12-04. Check the page again when something breaks.

## Auth

- Reads need no account. We do not log in.
- Login uses `login` + `password_hash` (SHA1 of a salted password), no API key. Not supported.

## Rate limits

- None published. We use **1 req/s** (`minIntervalMs: 1000`). Both sites are behind Cloudflare.

## Posts (`/post.json`)

- `api_version=2&include_tags=1` → `{ posts, tags: { name: type } }`. Types: general, artist,
  copyright, character, circle (→ our artist), faults (→ our meta).
- `limit`: up to 1000 works. We use 100.
- Paging: `<query> id:>N order:id` = oldest first.
- `id:1,2,3` works. **Two `id:` tags: only the last one counts.** So the adapter adds `id:>N` only when N > 0.
- `rating` s/q/e. Their `s` = safe = our `g`.
- `created_at` is unix seconds. `file_size`, `parent_id`, `source` are there.
- Deleted posts have no `file_url`: we skip them.
- `last_noted_at` > 0 = the post has notes.

## Notes

`/note.json?post_id=N`, one post per request. Only for posts with `last_noted_at` > 0.
Fields: `x, y, width, height, body, is_active`.

## Pools

- `post.json?tags=id:…&api_version=2&include_pools=1` → `pool_posts[].pool_id`.
- `/pool/show.json?id=N` → the pool with `posts[]` in page order. One request per pool.
- No series/collection category: we take every pool. `name` uses `_` for spaces.
- Pool page: `/pool/show/<id>`. Post page: `/post/show/<id>`.
