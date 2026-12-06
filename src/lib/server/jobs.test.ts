import { expect, test } from 'bun:test';
import { jobOf, jobStream, startJob } from './jobs';

test('a job runs in the background; SSE sends its state and its end, then closes', async () => {
	let finish!: (n: number) => void;
	expect(startJob(1, 'translate', () => new Promise<number>((r) => (finish = r)))).toBe(true);
	expect(startJob(1, 'retag', async () => {})).toBe(false); // one job per media at a time
	const read = jobStream(1).text();
	finish(3);
	const events = (await read).split('\n\n').filter((e) => e.startsWith('data: ')).map((e) => JSON.parse(e.slice(6)));
	expect(events).toEqual([{ kind: 'translate', state: 'running' }, { kind: 'translate', state: 'done', n: 3 }]);
	expect(jobOf(1)?.state).toBe('done');

	startJob(2, 'retag', async () => { throw new Error('tagger down'); });
	await Bun.sleep(0);
	expect(await jobStream(2).text()).toBe(`data: ${JSON.stringify({ kind: 'retag', state: 'failed', error: 'tagger down' })}\n\n`);
	expect(await jobStream(3).text()).toBe('data: null\n\n'); // no job: the page stops waiting
});
