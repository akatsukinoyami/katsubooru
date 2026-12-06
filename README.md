# KatsuBooru

Self-hosted mirror of booru sites (Danbooru first) by tag subscriptions.
A web portal to search and view, an admin area for sources and subscriptions,
and a background worker that downloads new posts.

Anonymous visitors see only `general` (safe) content. Log in to see everything.

See [PLAN.md](PLAN.md) for the design and what comes next.

## Run with Docker

```sh
cp .env.example .env   # set ADMIN_PASSWORD and ORIGIN (the address you open)
cp docker-compose.example.yml docker-compose.yml   # change paths and ports here; git ignores it
docker compose up -d --build                         # old Docker (e.g. Synology): docker-compose up -d --build
```

Open http://localhost:3000/login and make the owner account (it asks for `ADMIN_PASSWORD`; set it in `.env` first). Go to Admin → Sources, add a source, then add subscriptions.

## Develop

Needs [Bun](https://bun.com) >= 1.4 and `ffmpeg` in PATH.

```sh
bun install
cp .env.example .env
bun run dev      # web app
bun run worker   # background worker, in a second terminal
bun run test
bun run check    # type check
```

After changing `src/lib/server/db/schema.ts`: `bunx drizzle-kit generate`.
Migrations run on start.

## Notes

- `ORIGIN`: one address of the site with the right protocol (`http://katsu.local:3000`). The site also works
  by any other address (IP, mDNS name): form posts are checked by host in `src/hooks.server.ts`.
  Missing → the server assumes https, and login does not stick over plain http.

- Danbooru without an account allows 2 tags per query. A subscription is one query.
- Files are stored by SHA-256 under `data/media/`. The same file from two sites is stored once (md5 match).
