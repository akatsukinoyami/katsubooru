import { USER_AGENT } from '../config';

const lastCall = new Map<number, number>();

export class HttpError extends Error {
	constructor(message: string, readonly status: number) {
		super(message);
	}
}
const RETRY_429_MS = 60_000;
const MAX_429_RETRIES = 3;
// A stalled connection must not stop the worker forever. Covers reading the body too (big videos on a slow line).
const TIMEOUT_MS = 10 * 60_000;

/**
 * fetch that keeps at least minIntervalMs between calls to the same source,
 * and waits and retries when the site says 429 (too many requests).
 */
export async function politeFetch(
	sourceId: number,
	minIntervalMs: number,
	url: string | URL,
	headers: Record<string, string> = {}
) {
	for (let attempt = 0; ; attempt++) {
		// Book the slot before waiting: two callers for one site (worker loops) must not get the same slot.
		const at = Math.max(Date.now(), (lastCall.get(sourceId) ?? 0) + minIntervalMs);
		lastCall.set(sourceId, at);
		if (at > Date.now()) await Bun.sleep(at - Date.now());
		const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, ...headers }, signal: AbortSignal.timeout(TIMEOUT_MS) });
		if (res.status === 429 && attempt < MAX_429_RETRIES) {
			console.warn(`429 from ${new URL(url).host}, waiting ${RETRY_429_MS / 1000}s`);
			await Bun.sleep(RETRY_429_MS);
			continue;
		}
		if (!res.ok) {
			// Keep the site's own reason (Danbooru: {"message": "You cannot search for more than 2 tags…"}),
			// or the title of a web page (a bot check: "Just a moment...").
			const text = await res.text().catch(() => '');
			const msg = text.trim().startsWith('<') ? pageTitle(text) : (() => { try { return JSON.parse(text).message as unknown; } catch { return undefined; } })();
			const why = typeof msg === 'string' ? `: ${msg.slice(0, 200)}` : '';
			throw new HttpError(`${res.status} ${res.statusText} for ${new URL(url).pathname}${why}`, res.status);
		}
		return res;
	}
}

const pageTitle = (html: string) => `web page "${html.match(/<title>([^<]*)/i)?.[1]?.trim() ?? html.trim().slice(0, 80)}"`;

/**
 * JSON body; null when empty. Dapi errors come as a 200 with a JSON string ("Missing authentication…"): thrown.
 * A web page instead of data (site down, maintenance, bot check) throws with its title. */
export async function readJson<T>(res: Response): Promise<T | null> {
	const text = (await res.text()).trim();
	if (!text) return null;
	if (text.startsWith('<')) throw new Error(`the site sent a ${pageTitle(text)}, not data`);
	const v = JSON.parse(text);
	if (typeof v === 'string') throw new Error(v);
	return v as T;
}

/** readJson for answers that are never empty. */
export async function needJson<T>(res: Response): Promise<T> {
	const v = await readJson<T>(res);
	if (v == null) throw new Error('the site sent an empty answer');
	return v;
}
