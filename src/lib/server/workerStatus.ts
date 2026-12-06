import { WORKER_URL } from './config';

/**
 * What each worker loop does now. ms = for how long. Asked over HTTP, not the DB.
 * busyMs = for how long the worker's main thread has not come back from one piece of work (0–1 s is normal).
 */
export type WorkerStatus = { upMs: number; busyMs: number; loops: { name: string; doing: string; ms: number }[] };

/** null = the worker does not answer: down or restarting. */
export async function workerStatus(): Promise<WorkerStatus | null> {
	try {
		const res = await fetch(`${WORKER_URL}/status`, { signal: AbortSignal.timeout(3000) });
		return res.ok ? ((await res.json()) as WorkerStatus) : null;
	} catch {
		return null;
	}
}
