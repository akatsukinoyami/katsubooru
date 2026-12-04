// Turn site markup into plain text. We never render site HTML: it is untrusted.

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };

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
