// Tests get their own empty database, never data/db.sqlite.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'katsubooru-test-'));
// tagger.test.ts runs a fake tagger here. Config reads it once, before any test file starts.
process.env.TAGGER_URL = 'http://localhost:18790';
// translate.test.ts fakes the DeepSeek answer; no real request is made.
process.env.DEEPSEEK_API_KEY = 'test';
