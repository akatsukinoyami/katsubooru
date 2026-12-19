import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import { migrate } from 'drizzle-orm/bun-sqlite/migrator';
import { DATA_DIR, DB_PATH } from '../config';
import * as schema from './schema';

mkdirSync(DATA_DIR, { recursive: true });
const sqlite = new Database(DB_PATH, { create: true });
// WAL: the web app reads while the worker writes.
sqlite.run('PRAGMA journal_mode = WAL');
// FULL = one disk sync per write: 120+ ms on the Docker bind mount. NORMAL in WAL mode is still safe from corruption.
sqlite.run('PRAGMA synchronous = NORMAL');
// 5 s: bun:sqlite blocks the whole web server while it waits. The worker raises it (worker.ts).
sqlite.run('PRAGMA busy_timeout = 5000');
sqlite.run('PRAGMA foreign_keys = ON');

export const db = drizzle(sqlite, { schema });
const migrations = { migrationsFolder: process.env.MIGRATIONS_DIR ?? 'drizzle' };
// Web and worker start together. When the other process applied a migration first, ours fails; the second try sees it done.
try { migrate(db, migrations); } catch { migrate(db, migrations); }
// Table stats for the query planner. Without them SQLite picked post_parent over post_media and the worker's alias
// query ran for hours (2026-12-19). 0x10002 also analyzes tables that have no stats yet; it is quick when they are fresh.
sqlite.run('PRAGMA optimize = 0x10002');

export { schema };
