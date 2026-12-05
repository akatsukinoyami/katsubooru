// Speed test of the WD tagger model, before we build the tagger service. Usage: bun bench.ts <dir with model.onnx and tags.csv> <image>...
import * as ort from 'onnxruntime-node';
const [dir, ...files] = process.argv.slice(2);
const S = 448;
const names = (await Bun.file(`${dir}/tags.csv`).text()).trim().split('\n').slice(1).map((l) => l.split(',')[1]);
let t = performance.now();
const sess = await ort.InferenceSession.create(`${dir}/model.onnx`);
console.log(`load ${Math.round(performance.now() - t)} ms, input ${sess.inputNames}`);
for (const f of files) {
	t = performance.now();
	// Square on white, 448×448, BGR bytes (the model was trained so).
	const p = Bun.spawn(['ffmpeg', '-v', 'error', '-i', f, '-vf', `scale=${S}:${S}:force_original_aspect_ratio=decrease,pad=${S}:${S}:(ow-iw)/2:(oh-ih)/2:white`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-']);
	const px = new Uint8Array(await new Response(p.stdout).arrayBuffer());
	const prep = performance.now() - t;
	const input = new ort.Tensor('float32', Float32Array.from(px), [1, S, S, 3]);
	t = performance.now();
	const out = await sess.run({ [sess.inputNames[0]]: input });
	const run = performance.now() - t;
	const prob = out[sess.outputNames[0]].data as Float32Array;
	const top = [...prob].map((v, i) => [names[i], v] as const).filter(([, v], i) => i < 4 || v > 0.35).sort((a, b) => b[1] - a[1]);
	console.log(`${f.split('/').pop()}: prep ${Math.round(prep)} ms, model ${Math.round(run)} ms\n  ${top.slice(0, 25).map(([n, v]) => `${n} ${v.toFixed(2)}`).join(', ')}`);
}
