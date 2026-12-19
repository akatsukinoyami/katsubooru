# KatsuBooru — plan

Background service. It mirrors images and videos from booru sites by tag subscriptions.
Status: see Progress below.

## Progress

Step 1 (done): SvelteKit + Bun + SQLite/Drizzle, Danbooru adapter, worker (`id > max_seen`,
rate limit, md5 check, exact dedupe by md5), ffmpeg thumbnails, search with AND/NOT/OR/rating,
tag autocomplete with counts, safe-only for anonymous, password login, admin for sources
and subscriptions, Docker.

Maintenance (`/admin/maintenance`): delete records whose file is missing, delete records with no
post, queue missing files for the worker to download again (`media.needs_repair`).

Next, in order:
1. More sources: Gelbooru and rule34 (one `gelbooru` adapter, done), e621, Moebooru (all done).
2. pHash + variants. Done: pHash per media (worker), "Variants" and "Related" on the media page.
   Merge of near-same files: done (worker, after pHash). Left: videos and gifs (never merged), a split button.
   Later: Twitter etc. via gallery-dl, only as a better file or an artist tag; booru posts give the tags.
3. Pools → image sets. Done for Danbooru, e621 (series only) and Moebooru (all pools): `/sets`, set page, page bar on media,
   missing pages + "Fetch missing pages", pools from several sites merged into one set.
   Left: manual sets, a split button for wrongly merged sets.
4. Notes (translations) overlay. Done for Danbooru, with artist's commentary and pixiv page links.
   Gelbooru / rule34 / e621 / Moebooru notes done too. Left: refresh notes added on the site later.
5. Tag aliases + merge suggestions page (done: manual aliases and suggestions on `/admin/tags`; left: Danbooru alias import).
6. User accounts and roles (done: `/login`, `/admin/users`, password change on `/settings`).
7. Blacklisted tags per user: media with these tags is hidden in search and sets
   (like booru blacklists). Anonymous: a cookie per browser, set on `/settings` (done: search, sets, variants).
   Logged in: the list lives in the user row, not in the cookie (done).
8. i18n: UI text in several languages (at least English and Russian).

## Goals

1. Sources: every site the user turns on in settings. Optional API keys. Per-site rate limits.
2. Tag subscriptions: a list of tags (or tag queries) to follow.
3. Database with tags.
4. Runs in the background, checks about once a day, downloads only new posts.
5. Same picture on several sites = one file (the best one), linked to all source IDs.
6. Image sets (comics, manga) in the right page order, also for sites that have no sets.
7. Translations (if the source has them).
8. Search by tags with autocomplete and post counts, like on booru sites.

## Parts

One SvelteKit app + one worker process. Same code base, same DB.

| Part | Where | What |
|---|---|---|
| Portal | `/`, `/media/…`, `/sets/…` | search, view media, sets, translations |
| Admin | `/admin/…` | sources + API keys, subscriptions, tag merges, worker status |
| Worker | `bun src/worker.ts` | checks, downloads, hashes, merge suggestions |

- Admin is only a route group. Access check in `hooks.server.ts` for `/admin/*`.
- Admin never calls sites. It writes settings to the DB; the worker reads them on the next loop.
- "Check now" button = sets a flag in the DB, the worker sees it.

## Access

- Anonymous: portal shows only `general` (safe) media. Admin is closed.
- Accounts: role `user` sees every rating, `admin` also has the admin pages.
- The filter is on the server, in every query. Not only hidden in the UI.
- Files and thumbnails are served by a route that checks the rating, not as a static folder.
  Otherwise anyone who knows a file hash can open any file.
- Autocomplete for anonymous uses `tag.safe_count` and hides tags with 0.
  Otherwise counts show that explicit tags exist.
- Rating map: Danbooru g/s/q/e, Gelbooru/rule34 general/sensitive/questionable/explicit,
  e621/Moebooru s/q/e (their `s` = safe). Only `general` (and e621/Moebooru `s`) is safe.
- Media on several sites with different ratings → take the strictest.

User accounts (done):
- Roles: anonymous (safe only) → user (safe + unsafe) → admin (all + admin pages, manages `user` accounts)
  → owner (also manages admins and owners: permission `admins.manage`).
- The first account is made on `/login` and is owner. It needs `ADMIN_PASSWORD` from `.env` when that is set.
  After that `ADMIN_PASSWORD` is not used. An admin makes the other accounts on `/admin/users`. No open sign-up.
- `user` table: name, password hash (Bun.password, argon2id), role, blacklist. `session` table: sha256 of the
  cookie token, 30 days. A new password ends the other sessions of that user.
- Every page and form action checks a permission, never a role: `can(locals, perm)` / `need(locals, perm)`
  (`src/lib/server/perms.ts`). Admin pages are guarded by path in `hooks.server.ts`; an action that needs another
  permission than its page calls `need()`. Roles → permissions map is a constant in code. `Perm` is a type,
  so a typo is a compile error.
- Not planned: roles and permissions editable in the DB/UI (add only if really needed).

## Repo (public on GitHub)

- No secrets in git. API keys live in the DB, the DB and media live in `data/` (gitignored).
- `ADMIN_PASSWORD` and other settings in `.env` (gitignored), example in `.env.example`.

## Sources (first round)

API notes per site: `docs/sources/<site>.md`. Rate limits live in the adapter code, not in the DB.


| Site | API | Key | Count | Sets (pools) | Translations (notes) | Hash |
|---|---|---|---|---|---|---|
| Danbooru | JSON | optional | `/counts/posts.json` | yes | yes, in the post with `only=notes` | md5 |
| Gelbooru | dapi XML/JSON | required now | `count` attr | no in API | yes, XML, 1 req/post, `has_notes` | md5 |
| rule34.xxx | dapi (Gelbooru-like) | required now | `count` attr | no | yes, same as Gelbooru | md5 |
| e621 | JSON | optional | — | yes, via post `pools[]` | yes, `/notes.json?search[post_id]=1,2`, `has.notes` | md5 |
| yande.re / Konachan | Moebooru JSON | no | — | yes | yes, `/note.json?post_id=N` (1 post), `last_noted_at` | md5 |

Each source = one small adapter: `search(tags, after_id)`, `pools(post)`, `notes(post)`.

## Checking for new posts

Idea from the user: ask `count`, if it grew, fetch the difference.

Problem: count also drops when posts are deleted. 3 new + 3 deleted = same count, new posts missed.

Better: keep `max_seen_id` per (subscription, source). Ask `tags id:>max_seen_id`.
Danbooru, Gelbooru, rule34 and e621 all support `id:>N`. One request when nothing is new.

## Same picture on several sites

Two levels:
1. Exact: md5 of the file (sites give it in the API, no download needed).
2. Near: perceptual hash (pHash/dHash, lib `imagehash`). Same picture in other size or format = small hash distance.
   Video: hash a few frames (ffmpeg).

Risk: pHash sees only the coarse picture. Small edits (other accessory, censor bars, text
removed) give the same or almost the same hash. These are variants, not duplicates.

So pHash only finds candidates. Merge rule:
1. Same md5 → merge.
2. pHash close (<= 8) → candidate. Then compare both files at 256×256 in 4×4 px blocks: the mean color
   of each block. Merge only if every block is close (max channel difference <= 12).
   Measured on our files: recompression and resize give up to ~7, a 2% box or an 8% color patch 15+.
   One block with a big difference = variant.
3. Same aspect ratio required. Source hints help: same pixiv/twitter URL → likely same;
   site says parent/child → variant.
4. Variant → keep both files, do not merge. Put them in one image set of kind `variants`.

Mistake cost: a wrong merge loses a file, a missed merge only wastes disk. When in doubt, do not merge.

When two posts match: keep the best file (bigger resolution, then lossless format, then bigger file).
Both source posts link to the same `media` row. The other file is deleted; each post keeps its own md5.

## Image sets

- Our set (`image_set`) is like `media`; a pool on a site (`set_source`) is like `post`.
  `set_page` = pages of one site pool in its order, with the md5 of each page (read from the site
  without the file), so a page is found from any site. Only `series` pools; collections are skipped.
- Two site pools = one set when they share pages (same md5): at least half of the smaller pool
  and 2+ pages (1 if the pool has one page). One shared cover does not merge two comics.
- Page order: the longest pool's order; a page only in another pool goes after its neighbour there.
- Posts from Gelbooru / rule34 join a set when their md5 matches a page in a known pool.
- Missing pages: if a pool has pages we did not download (the tag search did not catch them),
  show it on the pool and on its pages ("3 of 12 pages missing"), with a button to fetch them.
- Manual sets: the user can make a set and set the order.
- Variants and related: not stored, found when the media page opens. Order = post date.
  - Variant: pHash distance <= 8 and same aspect ratio, or <= 12 with a site parent/child link.
  - Related: site parent/child link, but a different picture.
  - Pages of the same set are not shown as variants: CG comics share one background,
    so pHash finds their pages close.

## Translations

Danbooru, e621 and Moebooru have notes: text boxes with position on the image.
Save them in the DB (`note` table). Shown as boxes on the image, text on hover. Not burned into the file.
Artist's commentary (original + translation) is stored on `post`. Posts saved before this are
backfilled by the worker, 100 per source per minute (`post.meta_at` null = not read yet).

## Search

- Query syntax like booru: `tag1 tag2 -tag3 {tag4 ~ tag5} rating:s`.
  Space = AND, `-` = NOT, `{a ~ b ~ c}` = OR group (Gelbooru style). Many OR groups are allowed.
  `source:gelbooru` / `-source:gelbooru`: media that has (or has no) post from that site (name as in admin).
  Autocomplete suggests site names after `source:`.
  SQL: each plain tag or OR group = one `EXISTS (... tag_id IN (...))`.
- Autocomplete: `GET /api/tags?q=pref` → top 10 by `media_count`, prefix match on name
  (index on `name`). Counts are from our mirror, not from the sites.
- `media_count` is stored, not counted per request.
- The only client JS: a small Svelte input that calls this endpoint. Search itself is a normal
  GET form, so it works without JS.
- Later, if needed: search inside the name, not only prefix.

## Same tag, other names

Sites can name one thing in different ways. Tags stay as the sites give them; an alias joins names in search.

- Default: same name (lowercase, spaces → `_`) = same tag. Works for most tags.
- Danbooru alias list (`/tag_aliases.json`) → import as aliases.
- Manual (`/admin/tags`): "A is another name of B". Nothing is moved or deleted.
  Search and blacklist find any name of the group. A subscription asks each site for the group name
  that site has most posts with.
- Alias suggestions (on `/admin/tags`):
  Example: Gelbooru `cat_ears`, Danbooru `neko_ears` on the same pictures.
  - Source: only media with posts from 2+ sites.
  - Pair = tag A only on site X's post, tag B only on site Y's post, same media.
  - Score = shared media / max(media of A, media of B) (max: a subset tag is not an alias). Suggest when shared >= 5 and score >= 0.8
    (start values, tune on real data).
  - Computed on page load (one SQL query, fast on current data). Same tag type only, no meta tags.
  - Page shows A, B, counts, a few sample pictures, buttons Make alias / Reject.
  - Reject is stored, the pair does not come back. Never made without the user.

## Data (SQLite)

- `source` — site, enabled, api key, rate limit
- `subscription` — tag query
- `sub_state` — subscription × source → max_seen_id, last_check
- `media` — rating (strictest of its posts), file path, sha256, phash, width, height, format, size
- `post` — source + source post id → media_id, md5 (the site's; after a merge it can differ from media.md5),
  rating, author, score, url
- `tag_alias` — name → target name (one level: a target is never an alias)
- `tag_merge_suggestion` — tag a, tag b, shared, score, status (new / done / rejected)
- `tag` — our own tag: name, type (artist, character, ...), `media_count`, `safe_count` (kept up to date by the worker)
- `media_tag` — tags per media (union of tags from all its posts)
- `image_set` — our set (comic): title, fetch-missing flag
- `set_source` — a pool on a site → our set
- `set_page` — pages of one site pool: position, site post id, md5
- `note` — media, x, y, w, h, text, language

Files on disk: by hash, e.g. `media/ab/cd/abcd….png`.

## Stack (proposal)

Web app for a home server. Server-side rendering (SSR), almost no JS.

- Runtime: Bun (>= 1.3.14 for `Bun.Image`).
- TypeScript, SvelteKit (adapter-node, run with Bun). SSR pages, forms via form actions (work without JS).
- SQLite via built-in `bun:sqlite` in WAL mode + Drizzle ORM (typed schema, migrations).
  Web reads while the worker writes. Files stay on disk, not in the DB.
- Worker: separate process (`bun src/worker.ts`), same `$lib` code for DB and adapters.
  A loop that sleeps until the next check. Not inside the SvelteKit server process.
- Hashing: ffmpeg turns any image or video frame into a small grayscale pixel grid,
  own dHash/pHash (~20 lines) on top. One path for jpg/png/gif/webp/avif/video.
- Thumbnails: also ffmpeg (one path for all formats). `Bun.Image` not used: no raw pixels, few formats on Linux.
- Settings / subscriptions: own small SSR forms (no free admin like Django).
- Deploy: Docker, one image, two containers (web + worker), shared volume for DB and media.

Rejected: Django (user's choice), Sails.js (old, weak ORM, low activity), Go (user does not know it).

Why SQLite is enough: one writer (the worker), few readers (home users).
1M posts / 10M tag rows is fine with indexes. Near-hash search = load all pHashes (8 bytes each)
in memory and compare; 1M items takes milliseconds.
Move to Postgres only if many users write at the same time.

## Open questions

- (none yet)
