import { viewableMedia } from '#lib/server/media.ts';
import { jobStream } from '#lib/server/jobs.ts';

// SSE: the end of this media's background job (translate, retag). See jobs.ts.
export const GET = ({ params, locals }) => jobStream(viewableMedia(params.id, locals).id);
