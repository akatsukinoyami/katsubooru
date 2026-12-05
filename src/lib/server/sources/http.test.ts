import { expect, test } from 'bun:test';
import { readJson } from './http';

test('readJson', async () => {
	expect(await readJson(new Response(' '))).toBeNull();
	expect(await readJson(new Response('[1]'))).toEqual([1]);
	expect(readJson(new Response('"Missing authentication"'))).rejects.toThrow('Missing authentication');
	expect(readJson(new Response('<html><title>Just a moment...</title>'))).rejects.toThrow('web page "Just a moment..."');
});
