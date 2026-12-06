// Long work started from a page (OCR + translation, model tags): it runs here in the background, and the action
// answers at once. A slow answer gets cut (Bun closes a connection that is quiet for 10 s, proxies after ~60 s).
// The page learns the end over SSE (one-way stream: server → browser), open only while a job runs.
// shortcut: in memory, one job per media at a time; a restart forgets running jobs (the page stops waiting at reload).
export type Job = { kind: 'translate' | 'translateNotes' | 'retag'; state: 'running' | 'done' | 'failed'; n?: number; error?: string };

const jobs = new Map<number, Job>();
const bus = new EventTarget();
const KEEP_MS = 60_000; // a finished job stays this long, so a page that connects late still gets the end

export const jobOf = (mediaId: number) => jobs.get(mediaId) ?? null;

/** False when a job of this media is running already. */
export function startJob(mediaId: number, kind: Job['kind'], work: () => Promise<number | void>) {
	if (jobs.get(mediaId)?.state === 'running') return false;
	const set = (j: Job) => {
		jobs.set(mediaId, j);
		bus.dispatchEvent(new CustomEvent(String(mediaId), { detail: j }));
		if (j.state !== 'running') setTimeout(() => jobs.get(mediaId) === j && jobs.delete(mediaId), KEEP_MS);
	};
	set({ kind, state: 'running' });
	work().then(
		(n) => set({ kind, state: 'done', n: n ?? undefined }),
		(e) => {
			console.error(`${kind} media ${mediaId}:`, e);
			set({ kind, state: 'failed', error: e instanceof Error ? e.message : String(e) });
		}
	);
	return true;
}

/** SSE: the job now, then each change; ends after the job ends. A comment every 5 s keeps the connection open. */
export function jobStream(mediaId: number) {
	const enc = new TextEncoder();
	let stop = () => {};
	return new Response(
		new ReadableStream({
			start(c) {
				const send = (j: Job | null) => {
					c.enqueue(enc.encode(`data: ${JSON.stringify(j)}\n\n`));
					if (j?.state !== 'running') (stop(), c.close());
				};
				const on = (e: Event) => send((e as CustomEvent<Job>).detail);
				const ping = setInterval(() => c.enqueue(enc.encode(': ping\n\n')), 5000);
				stop = () => (clearInterval(ping), bus.removeEventListener(String(mediaId), on));
				bus.addEventListener(String(mediaId), on);
				send(jobOf(mediaId));
			},
			cancel: () => stop()
		}),
		{ headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' } }
	);
}
