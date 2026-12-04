import { danbooru } from './danbooru';
import type { Adapter, SourceRow } from './types';

export const ADAPTERS: Record<SourceRow['kind'], Adapter> = { danbooru };
