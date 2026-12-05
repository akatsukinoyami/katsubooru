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
sqlite.run('PRAGMA busy_timeout = 30000');
sqlite.run('PRAGMA foreign_keys = ON');

export const db = drizzle(sqlite, { schema });
migrate(db, { migrationsFolder: process.env.MIGRATIONS_DIR ?? 'drizzle' });

export { schema };
