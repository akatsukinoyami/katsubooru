import { join, resolve } from 'node:path';

export const DATA_DIR = resolve(process.env.DATA_DIR ?? 'data');
export const DB_PATH = join(DATA_DIR, 'db.sqlite');
export const MEDIA_DIR = join(DATA_DIR, 'media');
export const THUMB_DIR = join(DATA_DIR, 'thumbs');
// Alias suggestion candidates: the worker writes them, /admin/tags reads them.
export const ALIAS_PAIRS_PATH = join(DATA_DIR, 'alias-pairs.json');
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? '';
export const CHECK_INTERVAL_HOURS = Number(process.env.CHECK_INTERVAL_HOURS ?? 24);
export const USER_AGENT = 'KatsuBooru/0.1';
// A broken file can make ffmpeg hang; it is killed after this.
export const FFMPEG_TIMEOUT_MS = 2 * 60_000;
// Tagger service (tagger/ folder), e.g. http://192.168.1.20:8790. Empty = no automatic tags.
export const TAGGER_URL = (process.env.TAGGER_URL ?? '').replace(/\/$/, '');
// "Translate" on a picture: OCR runs locally in the tagger, only the found text goes to DeepSeek. Empty = no button.
export const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY ?? '';
export const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-flash';
// The worker answers "what are you doing" here (worker.ts). Docker network only: the port is not published.
export const WORKER_PORT = 6768;
export const WORKER_URL = (process.env.WORKER_URL ?? `http://worker:${WORKER_PORT}`).replace(/\/$/, '');
