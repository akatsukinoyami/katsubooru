import { danbooru } from './danbooru';
import { e621 } from './e621';
import { gelbooru } from './gelbooru';
import { moebooru } from './moebooru';
import type { Adapter, SourceRow } from './types';

export const ADAPTERS: Record<SourceRow['kind'], Adapter> = { danbooru, gelbooru, e621, moebooru };
