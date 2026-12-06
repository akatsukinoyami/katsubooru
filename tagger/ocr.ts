// Text on a picture, local only: a detector finds text boxes, manga-ocr reads each box (Japanese, vertical too).
// Models load on the first /ocr request, not at start: most days nobody asks.
import * as ort from 'onnxruntime-node';

const DET = 'ogkalu/comic-text-and-bubble-detector'; // RT-DETR, classes 0 bubble, 1 text in a bubble, 2 text outside
const OCR = 'l0wgear/manga-ocr-2025-onnx';
const D = 640, R = 224; // model input sizes
const MIN_SCORE = 0.5;
const MAX_TOKENS = 120; // a bubble is short; stops a model that repeats itself
const START = 2, END = 3; // decoder_start_token_id, eos_token_id (generation_config.json)

type Fetch = (model: string, files: string[]) => Promise<string>;
type Box = { x: number; y: number; width: number; height: number; text: string };

let models: Promise<{ det: ort.InferenceSession; enc: ort.InferenceSession; dec: ort.InferenceSession; vocab: string[] }> | undefined;
const load = (get: Fetch, ep: string) => (models ??= (async () => {
	const det = await get(DET, ['detector-v4-s_int8.onnx']);
	const ocr = await get(OCR, ['encoder_model.onnx', 'decoder_model.onnx', 'vocab.txt']);
	const open = (f: string) => ort.InferenceSession.create(f, { executionProviders: [ep] }).catch(() => ort.InferenceSession.create(f));
	return {
		det: await open(`${det}/detector-v4-s_int8.onnx`),
		enc: await open(`${ocr}/encoder_model.onnx`),
		dec: await open(`${ocr}/decoder_model.onnx`),
		vocab: (await Bun.file(`${ocr}/vocab.txt`).text()).split('\n')
	};
})().catch((e) => ((models = undefined), Promise.reject(e))));

/** RGB bytes of the picture (or a part of it), squeezed to size×size. */
async function rgb(file: Uint8Array, size: number, crop = '', gray = false) {
	const p = Bun.spawn(['ffmpeg', '-v', 'error', '-i', 'pipe:0', '-vf', `${crop}scale=${size}:${size}${gray ? ',format=gray' : ''}`,
		'-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { stdin: file, stdout: 'pipe', stderr: 'pipe', timeout: 60_000 });
	const px = new Uint8Array(await new Response(p.stdout).arrayBuffer());
	if ((await p.exited) !== 0 || px.length !== size * size * 3) throw new Error(`ffmpeg: ${await new Response(p.stderr).text()}`);
	return px;
}

/** HWC bytes to a CHW float tensor: (v / 255 - mean) / std. */
function chw(px: Uint8Array, size: number, mean: number, std: number) {
	const n = size * size, f = new Float32Array(3 * n);
	for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) f[c * n + i] = (px[i * 3 + c] / 255 - mean) / std;
	return new ort.Tensor('float32', f, [1, 3, size, size]);
}

export async function ocr(file: Uint8Array, w: number, h: number, get: Fetch, ep: string): Promise<Box[]> {
	const m = await load(get, ep);
	const out = await m.det.run({
		images: chw(await rgb(file, D), D, 0, 1),
		orig_target_sizes: new ort.Tensor('int64', BigInt64Array.from([BigInt(w), BigInt(h)]), [1, 2])
	});
	const [labels, boxes, scores] = [out.labels.data as BigInt64Array, out.boxes.data as Float32Array, out.scores.data as Float32Array];
	const found: Box[] = [];
	for (let i = 0; i < scores.length; i++) {
		if (scores[i] < MIN_SCORE || labels[i] === 0n) continue;
		const x = Math.max(0, Math.floor(boxes[i * 4])), y = Math.max(0, Math.floor(boxes[i * 4 + 1]));
		const width = Math.min(w, Math.ceil(boxes[i * 4 + 2])) - x, height = Math.min(h, Math.ceil(boxes[i * 4 + 3])) - y;
		if (width < 8 || height < 8) continue;
		// Gray first, like manga-ocr does: colour of the page says nothing about the text.
		const enc = await m.enc.run({ pixel_values: chw(await rgb(file, R, `crop=${width}:${height}:${x}:${y},`, true), R, 0.5, 0.5) });
		const text = await read(m, enc.last_hidden_state);
		if (text) found.push({ x, y, width, height, text });
	}
	// Manga order: right to left, then top to bottom.
	return found.sort((a, b) => b.x + b.width - (a.x + a.width) || a.y - b.y);
}

/** Greedy decoding. shortcut: no beam search and no past-key cache (the export has none); fine for one page on demand. */
async function read(m: { dec: ort.InferenceSession; vocab: string[] }, hidden: ort.Tensor) {
	const ids = [START];
	while (ids.length < MAX_TOKENS) {
		const out = await m.dec.run({ input_ids: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]), encoder_hidden_states: hidden });
		const logits = out.logits.data as Float32Array, v = out.logits.dims[2], at = (ids.length - 1) * v;
		let best = 0;
		for (let j = 1; j < v; j++) if (logits[at + j] > logits[at + best]) best = j;
		if (best === END) break;
		ids.push(best);
	}
	// No end after MAX_TOKENS: the model loops on text it cannot read (a long paragraph, Chinese). Nonsense, drop it.
	if (ids.length >= MAX_TOKENS) return '';
	// Character vocabulary: tokens join without spaces. [UNK] and the like are dropped.
	return ids.slice(1).map((i) => m.vocab[i] ?? '').filter((t) => !/^\[.*\]$/.test(t)).map((t) => t.replace(/^##/, '')).join('').trim();
}
