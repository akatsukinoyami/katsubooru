import { thumbPath } from '#lib/server/ingest.ts';
import { viewableMedia } from '#lib/server/media.ts';

export const GET = ({ params, locals }) => {
	const m = viewableMedia(params.id, locals);
	return new Response(Bun.file(thumbPath(m.sha256)), {
		headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=31536000, immutable' }
	});
};
