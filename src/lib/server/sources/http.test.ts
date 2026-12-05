import { expect, test } from 'bun:test';
import { politeFetch } from './http';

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
