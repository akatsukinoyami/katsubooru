import { expect, test } from 'bun:test';
import { crossSite } from './hooks.server.ts';

const req = (method: string, host: string, origin?: string) =>
	new Request('http://x/', { method, headers: { host, ...(origin && { origin }) } });

test('form posts must come from the same address', () => {
	expect(crossSite(req('POST', 'katsu.local:3000', 'http://katsu.local:3000'))).toBe(false);
	expect(crossSite(req('POST', '192.168.1.10:3000', 'http://192.168.1.10:3000'))).toBe(false);
	expect(crossSite(req('POST', 'katsu.local:3000', 'http://evil.com'))).toBe(true);
	expect(crossSite(req('POST', 'katsu.local:3000'))).toBe(true);
	expect(crossSite(req('GET', 'katsu.local:3000', 'http://evil.com'))).toBe(false);
});
