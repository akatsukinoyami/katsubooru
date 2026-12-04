# Danbooru

Main doc: https://danbooru.donmai.us/wiki_pages/help:api
Also: [help:users](https://danbooru.donmai.us/wiki_pages/help:users) (limits per user level),
[help:api_read_requests](https://danbooru.donmai.us/wiki_pages/help:api_read_requests),
[help:api_write_requests](https://danbooru.donmai.us/wiki_pages/help:api_write_requests).
Test server for scripts: https://testbooru.donmai.us

Notes taken 2026-12-04. Check the pages again when something breaks.

## Auth

- API key: profile page → "Generate API key".
- Basic auth `Authorization: Basic base64(login:api_key)`, or URL params `login=…&api_key=…`.
  We use Basic auth so the key is not in URLs and logs.
- User-Agent: the site wants a unique one with the user, e.g. `MyBot/1.0 (user #id)`.
  No browser UA, no library default UA. We send `KatsuBooru/0.1 (user #<id>)`;
  the id comes from `/profile.json` once per login. Without a key: `KatsuBooru/0.1`.

## Rate limits

- Reads: global 10 req/s for short bursts. For long sessions stay at about **1 req/s**.
  (help:api_read_requests says reads are unlimited; help:api says 10/s. We take the safe one.)
- Limits are shared by IP: several accounts on one IP share one limit.
- Over the limit → HTTP **429**. Current limits in the `x-rate-limit` response header (JSON).
  No `Retry-After`.
- Writes (we do not write): Member 1/s burst 10, Gold 2/s burst 30, Platinum+ 4/s burst 60.
- Bad bots get banned fast.

**In code:** `minIntervalMs: 1000` in `src/lib/server/sources/danbooru.ts`, for API calls
and file downloads. On 429 wait 60 s, up to 3 retries (`src/lib/server/sources/http.ts`).

## Search limits per user level

| Level | Tags per search | Max page | Search timeout |
|---|---|---|---|
| No account | 2 | 1000 | 3 s |
| Member | 3 | 1000 | 3 s |
| Gold / Platinum / Builder | no limit | 5000 | 9 s |

- Censored tags: Gold+ only.
- A subscription query with more tags than allowed: HTTP 422 `PostQuery::TagLimitError`.
  The worker turns this site off for that subscription (any 422, we do not read the text).
  Admin shows the site's message. Turn it on again by hand (play button).

## Paging

- `limit`: max 200 for `/posts.json`.
- `page=N` is capped (see table, HTTP 410 over the cap).
- `page=a<id>` / `page=b<id>` = after / before id. **No cap.** We use `page=a<max_seen_id>`.
  Results come newest first inside the page.

## Fields we use (`/posts.json`)

`id, md5, file_url, file_ext, image_width, image_height, file_size, rating (g/s/q/e), score,
source, created_at, tag_string_{general,artist,character,copyright,meta}, parent_id, has_children`.
Banned or restricted posts have no `file_url` / `md5`: we skip them but move `max_seen_id` past them.

Other endpoints for later: `/counts/posts.json?tags=…`, `/pools.json`, `/notes.json?search[post_id]=…`,
`/tag_aliases.json`.

## Status codes

200 OK · 400 bad request · 401 auth failed · 403 forbidden (level too low) · 404 · 410 page cap ·
429 throttled · 500 DB timeout · 502 heavy load · 503 down.
