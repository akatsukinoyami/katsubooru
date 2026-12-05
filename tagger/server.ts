// Tagger service: POST an image or a video, get Danbooru tags with scores. Runs on its own machine.
// Run: docker compose up -d (see README.md). It downloads the model on the first start.
import * as ort from 'onnxruntime-node';
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

const MODEL = process.env.MODEL ?? 'SmilingWolf/wd-swinv2-tagger-v3';
const DIR = `${process.env.MODELS_DIR ?? 'models'}/${MODEL.replace('/', '__')}`;
const PORT = Number(process.env.PORT ?? 8790);
const MIN_SCORE = 0.2; // lower ones are noise; the client picks its own cut above this
const S = 448; // model input size

for (const f of ['model.onnx', 'selected_tags.csv']) {
	if (existsSync(`${DIR}/${f}`)) continue;
	mkdirSync(DIR, { recursive: true });
	console.log(`downloading ${MODEL}/${f}`);
	const res = await fetch(`https://huggingface.co/${MODEL}/resolve/main/${f}`, { headers: { 'User-Agent': 'KatsuBooru/0.1' } });
	if (!res.ok) throw new Error(`${res.status} for ${f}`);
	await Bun.write(`${DIR}/${f}.part`, res);
	renameSync(`${DIR}/${f}.part`, `${DIR}/${f}`); // a cut download never looks finished
}

// category: 0 general, 4 character, 9 rating (general/sensitive/questionable/explicit)
const TAGS = (await Bun.file(`${DIR}/selected_tags.csv`).text()).trim().split('\n').slice(1).map((l) => {
	const [, name, category] = l.split(',');
	return { name, category: Number(category) };
});
const session = await ort.InferenceSession.create(`${DIR}/model.onnx`);
console.log(`${MODEL} ready, ${TAGS.length} tags, port ${PORT}`);

const MAX_FRAMES = 16;

/** Scores of one frame. at = seconds into a video (a fast seek), 0 = the first frame or the picture. */
async function frameScores(file: string, at: number) {
	// Square on white, 448×448, BGR bytes: the model was trained so.
	const p = Bun.spawn(['ffmpeg', '-v', 'error', ...(at ? ['-ss', String(at)] : []), '-i', file, '-vf',
		`scale=${S}:${S}:force_original_aspect_ratio=decrease,pad=${S}:${S}:(ow-iw)/2:(oh-ih)/2:white`,
		'-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], { stdout: 'pipe', stderr: 'pipe', timeout: 60_000 });
	const px = new Uint8Array(await new Response(p.stdout).arrayBuffer());
	if ((await p.exited) !== 0 || px.length !== S * S * 3) throw new Error(`ffmpeg: ${await new Response(p.stderr).text()}`);
	const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', Float32Array.from(px), [1, S, S, 3]) });
	return out[session.outputNames[0]].data as Float32Array;
}

async function duration(file: string) {
	const p = Bun.spawn(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { stdout: 'pipe', timeout: 30_000 });
	return Number(await new Response(p.stdout).text()) || 0; // N/A (a picture) = 0
}

/**
 * frames > 1: that many frames spread over the video. A tag's score is its 2nd best frame:
 * two frames must agree, so one odd frame adds no junk, but a scene seen in 2+ samples counts.
 */
async function tag(file: string, frames: number) {
	const len = frames > 1 ? await duration(file) : 0;
	const at = len ? Array.from({ length: frames }, (_, i) => (len * (i + 0.5)) / frames) : [0];
	const all = [];
	for (const t of at) all.push(await frameScores(file, t));
	const pick = all.length > 1 ? 1 : 0;
	return TAGS.flatMap((t, i) => {
		const score = all.map((s) => s[i]).sort((a, b) => b - a)[pick];
		return score >= MIN_SCORE || t.category === 9 ? [{ ...t, score: Math.round(score * 1000) / 1000 }] : [];
	}).sort((a, b) => b.score - a.score);
}

Bun.serve({
	port: PORT,
	maxRequestBodySize: 4 * 1024 ** 3, // long videos; the body goes to disk, not memory
	async fetch(req) {
		const url = new URL(req.url);
		if (req.method === 'GET' && url.pathname === '/') return Response.json({ model: MODEL });
		if (req.method !== 'POST' || url.pathname !== '/tag') return new Response('Not found', { status: 404 });
		// A file, not a pipe: ffmpeg must seek, and many mp4 files have their index at the end.
		const file = `${tmpdir()}/tag-${crypto.randomUUID()}`;
		try {
			await Bun.write(file, req);
			const frames = Math.min(MAX_FRAMES, Math.max(1, Number(url.searchParams.get('frames')) || 1));
			return Response.json({ model: MODEL, tags: await tag(file, frames) });
		} catch (e) {
			return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
		} finally {
			rmSync(file, { force: true });
		}
	}
});
