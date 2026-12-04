import { USER_AGENT } from '../config';

const lastCall = new Map<number, number>();

/** fetch that keeps at least minIntervalMs between calls to the same source. */
export async function politeFetch(sourceId: number, minIntervalMs: number, url: string | URL) {
	const wait = (lastCall.get(sourceId) ?? 0) + minIntervalMs - Date.now();
	if (wait > 0) await Bun.sleep(wait);
	lastCall.set(sourceId, Date.now());
	const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
	if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${new URL(url).pathname}`);
	return res;
}
