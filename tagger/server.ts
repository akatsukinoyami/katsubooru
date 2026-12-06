// Tagger service: POST an image (or a video frame: KatsuBooru cuts them), get Danbooru tags with scores. Also /ocr (ocr.ts).
// Run: docker compose up -d (see README.md). It downloads the model on the first start.
import * as ort from 'onnxruntime-node';
import { existsSync, mkdirSync, renameSync } from 'node:fs';
import { ocr } from './ocr.ts';

const MODEL = process.env.MODEL ?? 'SmilingWolf/wd-swinv2-tagger-v3';
const PORT = Number(process.env.PORT ?? 8790);
const MIN_SCORE = 0.2; // lower ones are noise; the client picks its own cut above this
const S = 448; // model input size

/** Hugging Face files into MODELS_DIR (once). Returns the model's folder. */
async function get(model: string, files: string[]) {
	const dir = `${process.env.MODELS_DIR ?? 'models'}/${model.replace('/', '__')}`;
	for (const f of files) {
		if (existsSync(`${dir}/${f}`)) continue;
		mkdirSync(dir, { recursive: true });
		console.log(`downloading ${model}/${f}`);
		const res = await fetch(`https://huggingface.co/${model}/resolve/main/${f}`, { headers: { 'User-Agent': 'KatsuBooru/0.1' } });
		if (!res.ok) throw new Error(`${res.status} for ${f}`);
		await Bun.write(`${dir}/${f}.part`, res);
		renameSync(`${dir}/${f}.part`, `${dir}/${f}`); // a cut download never looks finished
	}
	return dir;
}
const DIR = await get(MODEL, ['model.onnx', 'selected_tags.csv']);

// category: 0 general, 4 character, 9 rating (general/sensitive/questionable/explicit)
const TAGS = (await Bun.file(`${DIR}/selected_tags.csv`).text()).trim().split('\n').slice(1).map((l) => {
	const [, name, category] = l.split(',');
	return { name, category: Number(category) };
});
// TAGGER_EP=webgpu: run on the GPU (on Linux through Vulkan; the container needs /dev/dri). Falls back to the CPU.
let EP = process.env.TAGGER_EP || 'cpu';
const session = await ort.InferenceSession.create(`${DIR}/model.onnx`, { executionProviders: [EP] }).catch((e) => {
	console.error(`${EP} failed, using cpu:`, e);
	EP = 'cpu';
	return ort.InferenceSession.create(`${DIR}/model.onnx`);
});
console.log(`${MODEL} ready on ${EP}, ${TAGS.length} tags, port ${PORT}`);

async function tag(file: Uint8Array) {
	// Square on white, 448×448, BGR bytes: the model was trained so. ffmpeg also takes the first frame of a video.
	const p = Bun.spawn(['ffmpeg', '-v', 'error', '-i', 'pipe:0', '-vf',
		`scale=${S}:${S}:force_original_aspect_ratio=decrease,pad=${S}:${S}:(ow-iw)/2:(oh-ih)/2:white`,
		'-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], { stdin: file, stdout: 'pipe', stderr: 'pipe', timeout: 60_000 });
	const px = new Uint8Array(await new Response(p.stdout).arrayBuffer());
	if ((await p.exited) !== 0 || px.length !== S * S * 3) throw new Error(`ffmpeg: ${await new Response(p.stderr).text()}`);
	const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', Float32Array.from(px), [1, S, S, 3]) });
	const score = out[session.outputNames[0]].data as Float32Array;
	return TAGS.flatMap((t, i) => (score[i] >= MIN_SCORE || t.category === 9 ? [{ ...t, score: Math.round(score[i] * 1000) / 1000 }] : []))
		.sort((a, b) => b.score - a.score);
}

// Requests in work now, for the admin log page (GET /).
const busy = { tag: 0, ocr: 0 };
const started = Date.now();

Bun.serve({
	port: PORT,
	maxRequestBodySize: 200 * 1024 * 1024,
	async fetch(req) {
		const url = new URL(req.url);
		if (req.method === 'GET' && url.pathname === '/') return Response.json({ model: MODEL, ep: EP, busy, upMs: Date.now() - started });
		if (req.method !== 'POST' || !['/tag', '/ocr'].includes(url.pathname)) return new Response('Not found', { status: 404 });
		const kind = url.pathname === '/ocr' ? 'ocr' : 'tag';
		busy[kind]++;
		try {
			const file = new Uint8Array(await req.arrayBuffer());
			if (url.pathname === '/ocr') {
				const [w, h] = ['w', 'h'].map((k) => Number(url.searchParams.get(k)));
				if (!(w > 0 && h > 0)) throw new Error('w and h (picture size) are needed');
				return Response.json({ boxes: await ocr(file, w, h, get, EP) });
			}
			return Response.json({ model: MODEL, tags: await tag(file) });
		} catch (e) {
			return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
		} finally {
			busy[kind]--;
		}
	}
});
