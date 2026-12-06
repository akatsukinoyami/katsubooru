import { expect, test } from 'bun:test';
import { needJson, politeFetch, readJson } from './http';

test('two callers for one site at once still keep its pace', async () => {
	const hits: number[] = [];
	const server = Bun.serve({ port: 0, fetch: () => { hits.push(Date.now()); return new Response('ok'); } });
	try {
		const url = `http://localhost:${server.port}/`;
		await Promise.all([1, 2, 3].map(() => politeFetch(-1, 100, url)));
		hits.sort((a, b) => a - b);
		expect(hits[1] - hits[0]).toBeGreaterThanOrEqual(90);
		expect(hits[2] - hits[1]).toBeGreaterThanOrEqual(90);
	} finally {
		server.stop(true);
	}
});

test('readJson', async () => {
	expect(await readJson(new Response(' '))).toBeNull();
	expect(await readJson(new Response('[1]'))).toEqual([1]);
	await expect(readJson(new Response('"Missing authentication"'))).rejects.toThrow('Missing authentication');
	await expect(readJson(new Response('<html><title>Just a moment...</title>'))).rejects.toThrow('web page "Just a moment..."');
});

test('needJson', async () => {
	await expect(needJson(new Response(''))).rejects.toThrow('empty answer');
	expect(await needJson(new Response('{"a":1}'))).toEqual({ a: 1 });
});
