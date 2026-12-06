import { WORKER_URL } from './config';

/** What each worker loop does now. ms = for how long. Asked over HTTP, not the DB: a hung worker does not answer. */
export type WorkerStatus = { upMs: number; loops: { name: string; doing: string; ms: number }[] };

/** null = the worker does not answer: down, or stuck in code that never gives the event loop back. */
export async function workerStatus(): Promise<WorkerStatus | null> {
	try {
		const res = await fetch(`${WORKER_URL}/status`, { signal: AbortSignal.timeout(3000) });
		return res.ok ? ((await res.json()) as WorkerStatus) : null;
	} catch {
		return null;
	}
}
