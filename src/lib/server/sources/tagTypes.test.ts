import { expect, test } from 'bun:test';
import { db, schema } from '../db';
import { unknownTags } from './tagTypes';

test('unknownTags: tag table first, then only the rest', () => {
	db.insert(schema.tag).values({ name: 'zz_test_artist', type: 'artist' }).onConflictDoNothing().run();
	const known = new Map([['zz_cached', 'meta']]);
	expect(unknownTags(known, ['zz_cached', 'zz_test_artist', 'zz_new', 'zz_new'])).toEqual(['zz_new']);
	expect(known.get('zz_test_artist')).toBe('artist');
});
