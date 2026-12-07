import { expect, test } from 'bun:test';
import { Glob } from 'bun';
import { dirname } from 'node:path';

// Every form button (action="?/name") has its action on the server: a lost one is a 404 only seen by clicking.
test('each ?/action in a page exists in its +page.server.ts', async () => {
	const missing: string[] = [];
	for await (const page of new Glob('src/routes/**/+page.svelte').scan()) {
		const names = [...(await Bun.file(page).text()).matchAll(/action="\?\/(\w+)"/g)].map((m) => m[1]);
		if (!names.length) continue;
		const server = `${dirname(page)}/+page.server.ts`;
		const actions = (await Bun.file(server).exists()) ? ((await import(`${process.cwd()}/${server}`)).actions ?? {}) : {};
		for (const n of names) if (!(n in actions)) missing.push(`${page}: ${n}`);
	}
	expect(missing).toEqual([]);
});
