# Gelbooru-style "dapi" (gelbooru.com, api.rule34.xxx)

Adapter: `src/lib/server/sources/gelbooru.ts`, kind `gelbooru`. One adapter serves both sites.

Docs:
- Gelbooru: https://gelbooru.com/index.php?page=wiki&s=view&id=18780 (newer) and
  https://gelbooru.com/index.php?page=help&topic=dapi (marked out of date by the site)
- rule34: https://api.rule34.xxx/

## Auth

Both sites need a key now, even to read. Without one: Gelbooru gives HTTP 401, rule34 gives
HTTP 200 with the JSON string `"Missing authentication…"`.

- Params `api_key` and `user_id` in the URL (no header option).
- `user_id` is the **numeric account id**, not the login (Danbooru is the other way round).
- Both are on the account options page (`/index.php?page=account&s=options`).
- rule34: one key per person. "Using multiple keys will result in a suspension."
- rule34: no ads or paywalls on anything that uses the API or serves its files.

## Rate limits

None published. Gelbooru: "We will occasionally ... throttle access to our API."
rule34: "API limits may be changed at any time." The adapter waits 1 s between requests.

## Posts

`/index.php?page=dapi&s=post&q=index&json=1`

- `limit`: Gelbooru hard limit 100, rule34 1000. We use 100.
- `pid`: page number. We do not use it: `tags=<query> id:>N sort:id:asc` gives the next posts.
- `tags`: anything the site search takes, metatags included.
- rule34 only: `fields=tag_info` adds tag types to each post.
- Gelbooru answer: `{"@attributes":{limit,offset,count},"post":[…]}`, no `post` key when empty.
  rule34 answer: a plain array, or an empty body.
- md5: Gelbooru `md5`, rule34 `hash`. No file size field.
- Rating: Gelbooru `general/sensitive/questionable/explicit`. rule34 `safe/questionable/explicit`;
  old-style `safe` includes sensitive, so we store it as `s`, never as general.
- Gelbooru escapes some tag names as HTML (`&#039;`).

## Tags

`/index.php?page=dapi&s=tag&q=index&json=1&names=a b c` (Gelbooru). Types: 0 general, 1 artist,
3 copyright, 4 character, 5 meta (6 = deprecated, stored as general).

## Checked live (2026-12-04)

Both sites with a key: `id:>N sort:id:asc` works, answer shapes as above, tag types come through
(gelbooru via the tag endpoint, rule34 via `tag_info`). rule34 has no `general` rating, so
`rating:general` finds nothing there.

## Notes (translations)

`/index.php?page=dapi&s=note&q=index&post_id=N`. XML only: `json=1` is ignored (checked on both
sites, `Content-Type: text/xml`). One post per request. Each `<note>` has `x y width height
is_active body`; `body` is escaped HTML. Posts have `has_notes` (Gelbooru `"true"`, rule34 `true`),
so we ask only for posts that have notes. No artist commentary in the API.
`{id:1 ~ id:2}` returns nothing on Gelbooru, so backfill asks `id:N` one post at a time.
