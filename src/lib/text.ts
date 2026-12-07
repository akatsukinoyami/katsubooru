// Turn site markup into plain text. We never render site HTML: it is untrusted.

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };

// Translation notes on a picture: text on hover (old way) or written over the picture. A user setting (cookie).
export const NOTES_COOKIE = 'notes';
export type NotesMode = 'hover' | 'inline';
export const NOTES_MODES: NotesMode[] = ['hover', 'inline'];
// Reading a set: each page translates itself when it opens (no translation yet). Off by default. A cookie.
export const AUTO_TRANSLATE_COOKIE = 'autotr';
export const parseNotesMode = (s: string | undefined): NotesMode => (NOTES_MODES.includes(s as NotesMode) ? (s as NotesMode) : 'hover');

/** Danbooru note body (small HTML: <br>, <b>, <tn>...) to plain text. */
export const noteText = (html: string) =>
	html
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<[^>]*>/g, '')
		.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e) => ENTITIES[e])
		.trim();

/** Split text into plain parts and links. DText `<https://x>` and `"label":https://x` become plain links. */
export function linkParts(text: string): { text: string; href?: string }[] {
	const clean = text.replace(/<(https?:\/\/[^>\s]+)>/g, '$1').replace(/"[^"\n]+":(https?:\/\/\S+)/g, '$1');
	return clean.split(/(https?:\/\/[^\s<>"]+)/).filter(Boolean).map((t) => (/^https?:\/\//.test(t) ? { text: t, href: t } : { text: t }));
}

// Russian ЙЦУКЕН keys and the US keys at the same place.
const RU = 'йцукенгшщзхъфывапролджэячсмитьбюё';
const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";

/** Text typed on the Russian layout by mistake, as the US layout would type it: "сфе" → "cat". undefined when nothing changes. */
export function fromRussianLayout(s: string) {
	const out = s.replace(/[а-яё]/g, (c) => EN[RU.indexOf(c)]);
	return out === s ? undefined : out;
}

type NoteBox = { x: number; y: number; width: number; height: number; ocr: boolean };
/** A site note under an OCR note is the same bubble twice (the page was read after its notes came): show the OCR one only. */
export function withoutCovered<T extends NoteBox>(notes: T[]): T[] {
	const ocr = notes.filter((n) => n.ocr);
	const inside = (n: NoteBox, o: NoteBox) => {
		const [cx, cy] = [n.x + n.width / 2, n.y + n.height / 2];
		return o.x <= cx && cx <= o.x + o.width && o.y <= cy && cy <= o.y + o.height;
	};
	return notes.filter((n) => n.ocr || !ocr.some((o) => inside(n, o)));
}
