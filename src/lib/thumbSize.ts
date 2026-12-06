// Width of a search thumbnail in px, a per-browser setting (cookie). Thumbs are made at 300 px: bigger is blurry.
export const THUMB_COOKIE = 'thumb';
export const THUMB = { min: 100, max: 300, step: 20, normal: 160 };
export const parseThumbSize = (s: string | undefined) => {
	const n = Number(s);
	return Number.isFinite(n) && n >= THUMB.min && n <= THUMB.max ? n : THUMB.normal;
};
