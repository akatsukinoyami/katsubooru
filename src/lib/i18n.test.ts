import { expect, test } from 'bun:test';
import { Glob } from 'bun';
import { DICTS, pickLang, translate } from './i18n';

test('translate', () => {
	expect(translate('en', 'Pages: {n}', { n: 3 })).toBe('Pages: 3');
	expect(translate('ru', 'Log in')).toBe('Войти');
	expect(translate('ru', 'no such text')).toBe('no such text');
});

test('pickLang', () => {
	expect(pickLang('ru', 'en')).toBe('ru');
	expect(pickLang(undefined, 'de-DE,ru;q=0.8')).toBe('ru');
	expect(pickLang('xx', null)).toBe('en');
});

// Every t('…') and msg('…') in the code has a translation in every language, and no translation is left unused.
test('every text is translated', async () => {
	const used = new Set<string>();
	for await (const f of new Glob('src/**/*.{ts,svelte}').scan()) {
		if (f.includes('i18n')) continue;
		const src = await Bun.file(f).text();
		for (const m of src.matchAll(/\b(?:t|msg)\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)) used.add(m[2].replace(/\\(.)/g, '$1'));
	}
	expect(used.size).toBeGreaterThan(50);
	for (const [lang, dict] of Object.entries(DICTS)) {
		expect({ lang, missing: [...used].filter((s) => !(s in dict)) }).toEqual({ lang, missing: [] });
		expect({ lang, unused: Object.keys(dict).filter((s) => !used.has(s)) }).toEqual({ lang, unused: [] });
	}
});
