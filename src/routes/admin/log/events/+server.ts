import { logLines } from '../lines.ts';
import { taggerStatus, workerStatus } from '#lib/server/workerStatus.ts';

// SSE for the log page: worker and tagger state and the new log lines, every 2 s while the page is open.
// The log is written by the worker process, so this asks the DB (one indexed query) instead of listening.
// The event id is the newest line: a reconnecting browser sends it back (Last-Event-ID) and misses nothing.
export const GET = ({ url, request }) => {
	const errors = url.searchParams.has('errors');
	let after = Number(request.headers.get('last-event-id') ?? url.searchParams.get('after')) || 0;
	const enc = new TextEncoder();
	let timer: Timer;
	return new Response(
		new ReadableStream({
			start(c) {
				const tick = async () => {
					const [worker, tagger] = await Promise.all([workerStatus(), taggerStatus()]);
					const lines = logLines(errors, after);
					if (lines.length) after = lines[0].id;
					try {
						c.enqueue(enc.encode(`id: ${after}\ndata: ${JSON.stringify({ worker, tagger, lines })}\n\n`));
						timer = setTimeout(tick, 2000);
					} catch {} // the page was closed while we asked
				};
				tick();
			},
			cancel: () => clearTimeout(timer)
		}),
		{ headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' } }
	);
};
