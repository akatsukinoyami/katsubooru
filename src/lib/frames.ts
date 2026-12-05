// Thumbnail border in search: what it shows is a user setting (cookie). The settings page shows this as the legend.
export const FRAME_COOKIE = 'frame';
export type FrameMode = 'off' | 'rating' | 'type';
export const FRAME_MODES: FrameMode[] = ['off', 'rating', 'type'];
export const parseFrameMode = (s: string | undefined): FrameMode => (FRAME_MODES.includes(s as FrameMode) ? (s as FrameMode) : 'rating');

/** What a search result is. The first that fits wins: set > variants > video > gif > picture. */
export type MediaKind = 'set' | 'variants' | 'video' | 'gif' | 'picture';

// No colour = the common case, so the marked ones stand out.
export const FRAMES = {
	rating: [
		{ key: 'e', label: 'Explicit', cls: 'border-red-600' },
		{ key: 'q', label: 'Questionable', cls: 'border-yellow-600' },
		{ key: 's', label: 'Sensitive', cls: 'border-transparent' },
		{ key: 'g', label: 'General', cls: 'border-transparent' }
	],
	type: [
		{ key: 'set', label: 'Page of a set', cls: 'border-purple-500' },
		{ key: 'variants', label: 'Has variants', cls: 'border-sky-500' },
		{ key: 'video', label: 'Video', cls: 'border-green-600' },
		{ key: 'gif', label: 'GIF', cls: 'border-pink-500' },
		{ key: 'picture', label: 'Picture', cls: 'border-transparent' }
	]
} as const;

export function frameClass(mode: FrameMode, m: { rating: string; kind: MediaKind }) {
	if (mode === 'off') return 'border-transparent';
	const key = mode === 'rating' ? m.rating : m.kind;
	return FRAMES[mode].find((f) => f.key === key)?.cls ?? 'border-transparent';
}

/** Hover text of a thumbnail: id, rating and type. */
export const frameTitle = (m: { id: number; rating: string; kind: MediaKind }) =>
	[`#${m.id}`, ...[FRAMES.rating.find((f) => f.key === m.rating), FRAMES.type.find((f) => f.key === m.kind)].map((f) => f?.label)].join(' · ');
