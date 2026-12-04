import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db, schema } from './db';
import { can, type Role } from './perms';

/** Media row, or 404 when it does not exist or the viewer may not see it. */
export function viewableMedia(id: string, locals: { role: Role }) {
	const m = db.select().from(schema.media).where(eq(schema.media.id, Number(id) || 0)).get();
	// 404 for hidden media too, so anonymous users cannot learn that it exists.
	if (!m || (m.rating !== 'g' && !can(locals, 'media.unsafe'))) error(404, 'Not found');
	return m;
}
