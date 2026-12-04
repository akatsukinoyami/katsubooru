import { danbooru } from './danbooru';
import { gelbooru } from './gelbooru';
import type { Adapter, SourceRow } from './types';

export const ADAPTERS: Record<SourceRow['kind'], Adapter> = { danbooru, gelbooru };
