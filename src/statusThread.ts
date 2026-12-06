// Answers /status for the worker from its own thread: long work in the main thread cannot block the answer.
// The main thread sends what each loop does, and counts seconds in `beat`. A beat that stops = main thread busy.
import type { WorkerStatus } from './lib/server/workerStatus';

declare const self: Worker;
const now = new Map<string, { doing: string; since: number }>();

self.onmessage = ({ data: m }: MessageEvent) => {
	if (m.init) {
		const beat = new Int32Array(m.beat as SharedArrayBuffer);
		const started = m.started as number;
		Bun.serve({
			port: m.port,
			fetch: () => Response.json({
				upMs: Date.now() - started,
				busyMs: Math.max(0, Date.now() - started - Atomics.load(beat, 0) * 1000),
				loops: [...now].map(([name, l]) => ({ name, doing: l.doing, ms: Date.now() - l.since }))
			} satisfies WorkerStatus)
		});
	} else if (m.doing == null) now.delete(m.name);
	else now.set(m.name, { doing: m.doing, since: m.since });
};
