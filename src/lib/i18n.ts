// i18n: the English text is the key. A missing translation shows the English text.
// Plurals: write "Pages: {n}", not "{n} pages", so no plural forms are needed.
import ru from './i18n/ru';

export const LANGS = { en: 'English', ru: 'Русский' } as const;
export type Lang = keyof typeof LANGS;
export const LANG_COOKIE = 'lang';
export const DICTS: Record<Exclude<Lang, 'en'>, Record<string, string>> = { ru };

export type Vars = Record<string, string | number | undefined>;

export function translate(lang: Lang, text: string, vars?: Vars) {
	const s = (lang === 'en' ? undefined : Object.hasOwn(DICTS[lang], text) ? DICTS[lang][text] : undefined) ?? text;
	return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m)) : s;
}

/** Marks a text for translation where it is defined; the component that shows it calls t(). */
export const msg = <S extends string>(s: S) => s;

/** The cookie, else the browser's first language we have, else English. */
export function pickLang(cookie: string | undefined, acceptLanguage: string | null): Lang {
	if (cookie && Object.hasOwn(LANGS, cookie)) return cookie as Lang;
	for (const part of (acceptLanguage ?? '').split(',')) {
		const l = part.trim().slice(0, 2).toLowerCase();
		if (Object.hasOwn(LANGS, l)) return l as Lang;
	}
	return 'en';
}
