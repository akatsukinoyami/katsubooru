// "Share with translation": the notes drawn into a copy of the picture, like the "over the picture" view.
import { noteTint } from './noteTint';

type Note = { x: number; y: number; width: number; height: number; body: string };
const MAX_PX = 16_000_000; // Safari draws nothing on a bigger canvas

/**
 * Lines of `text` no wider than `max`. Words split at spaces; a word (or Japanese without spaces) too long splits by letter,
 * with a hyphen in Latin and Cyrillic. shortcut: anywhere, not at syllables; a hyphenation library would do that.
 */
export function wrap(text: string, max: number, measure: (s: string) => number): string[] {
	const out: string[] = [];
	for (const para of text.split('\n')) {
		let line = '';
		for (const word of para.split(/(?<= )/)) {
			if (measure(line + word) <= max) { line += word; continue; }
			if (line) out.push(line.trimEnd());
			line = '';
			const hy = /[\p{Script=Latin}\p{Script=Cyrillic}]/u.test(word) ? '-' : '';
			for (const ch of word) {
				if (line && measure(line + ch + hy) > max) { out.push(line + hy); line = ''; }
				line += ch;
			}
		}
		out.push(line.trimEnd());
	}
	return out;
}

const words = (text: string) => text.split(/\s+/).filter((t) => t.length <= 15);

/** A JPEG of the picture with the notes written over it. `img` = the loaded full picture. */
export async function burnNotes(img: HTMLImageElement, notes: Note[]): Promise<Blob> {
	const s = Math.min(1, Math.sqrt(MAX_PX / (img.naturalWidth * img.naturalHeight)));
	const c = document.createElement('canvas');
	[c.width, c.height] = [Math.round(img.naturalWidth * s), Math.round(img.naturalHeight * s)];
	const ctx = c.getContext('2d')!;
	ctx.drawImage(img, 0, 0, c.width, c.height);
	// Colours are read from a small copy: the whole picture as pixels would be hundreds of MB.
	const k = Math.min(1, 800 / c.width);
	const small = document.createElement('canvas');
	[small.width, small.height] = [Math.round(c.width * k), Math.round(c.height * k)];
	const sctx = small.getContext('2d', { willReadFrequently: true })!;
	sctx.drawImage(c, 0, 0, small.width, small.height);
	const px = sctx.getImageData(0, 0, small.width, small.height).data;

	// Blurred copy for the note backdrops: halved down to 1/4 and doubled back up, each step smooths a bit (~4 px on screen).
	// ctx.filter = 'blur()' is missing in older Safari; one big jump down and up looks like dots.
	const scaled = (from: HTMLCanvasElement, w: number, h: number) => {
		const to = document.createElement('canvas');
		[to.width, to.height] = [Math.max(1, w), Math.max(1, h)];
		const g = to.getContext('2d')!;
		g.imageSmoothingQuality = 'high';
		g.drawImage(from, 0, 0, to.width, to.height);
		return to;
	};
	let blur = small;
	for (let i = 0; i < 2; i++) blur = scaled(blur, blur.width >> 1, blur.height >> 1);
	for (let i = 1; i >= 0; i--) blur = scaled(blur, small.width >> i, small.height >> i);

	// Same sizes as on screen, where the picture is ~800 px wide: text 12–16 px, a box at least 4 letters wide.
	const unit = c.width / 800;
	for (const n of notes) {
		const [x, y, w, h] = [n.x * s, n.y * s, n.width * s, n.height * s];
		let size = 16 * unit, lines: string[] = [], bw = w;
		for (; ; size -= unit) {
			ctx.font = `${size}px sans-serif`;
			// At least 4 letters wide, and as wide as the longest word: "Endura|nce" is hard to read.
			// Long runs (Japanese, no spaces) are cut anyway.
			const longest = Math.max(0, ...words(n.body).map((t) => ctx.measureText(t).width));
			bw = Math.min(c.width, Math.max(w, 4 * size, longest + size / 2));
			lines = wrap(n.body, bw - size / 2, (t) => ctx.measureText(t).width);
			if (lines.length * size * 1.2 <= h || size <= 12 * unit) break;
		}
		const bh = Math.max(h, lines.length * size * 1.2 + size / 2);
		const bx = Math.min(Math.max(x + w / 2 - bw / 2, 0), c.width - bw);
		const tint = noteTint(px, small.width, { x: x * k, y: y * k, width: w * k, height: h * k }, { x: bx * k, y: y * k, width: bw * k, height: bh * k });
		// Like on screen: the blurred picture, then the bubble colour see-through over it.
		ctx.save();
		ctx.beginPath();
		if (tint.oval) ctx.ellipse(bx + bw / 2, y + bh / 2, bw * 0.58, bh * 0.58, 0, 0, Math.PI * 2);
		else ctx.rect(bx, y, bw, bh);
		ctx.clip();
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(blur, 0, 0, c.width, c.height);
		ctx.fillStyle = tint.color.replace(')', ' / 0.9)');
		ctx.fill();
		ctx.restore();
		ctx.fillStyle = tint.dark ? 'white' : 'black';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		const top = y + bh / 2 - ((lines.length - 1) * size * 1.2) / 2;
		lines.forEach((l, i) => ctx.fillText(l, bx + bw / 2, top + i * size * 1.2));
	}
	return new Promise((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error('canvas'))), 'image/jpeg', 0.92));
}

/** The phone's share sheet; where there is none (most desktops), a download. */
export async function shareFile(blob: Blob, name: string) {
	const file = new File([blob], name, { type: blob.type });
	if (navigator.canShare?.({ files: [file] })) {
		try {
			return await navigator.share({ files: [file] });
		} catch (e) {
			if ((e as Error).name === 'AbortError') return; // closed the sheet
		}
	}
	const a = document.createElement('a');
	a.href = URL.createObjectURL(blob);
	a.download = name;
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
