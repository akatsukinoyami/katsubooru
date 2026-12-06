// Tagger service: POST an image (or a video frame: KatsuBooru cuts them), get Danbooru tags with scores. Runs on its own machine.
// Run: docker compose up -d (see README.md). It downloads the model on the first start.
import * as ort from 'onnxruntime-node';
import { existsSync, mkdirSync, renameSync } from 'node:fs';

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

Bun.serve({
	port: PORT,
	maxRequestBodySize: 200 * 1024 * 1024,
	async fetch(req) {
		const url = new URL(req.url);
		if (req.method === 'GET' && url.pathname === '/') return Response.json({ model: MODEL });
		if (req.method !== 'POST' || url.pathname !== '/tag') return new Response('Not found', { status: 404 });
		try {
			return Response.json({ model: MODEL, tags: await tag(new Uint8Array(await req.arrayBuffer())) });
		} catch (e) {
			return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
		}
	}
});
