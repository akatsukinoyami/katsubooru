import { TAGGER_URL, WORKER_URL } from './config';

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

export type TaggerStatus = { model: string; ep: string; upMs: number; busy: { tag: number; ocr: number } };

/** null = no tagger set up or it does not answer. */
export async function taggerStatus(): Promise<TaggerStatus | null> {
	if (!TAGGER_URL) return null;
	try {
		const res = await fetch(TAGGER_URL, { signal: AbortSignal.timeout(3000) });
		return res.ok ? ((await res.json()) as TaggerStatus) : null;
	} catch {
		return null;
	}
}
