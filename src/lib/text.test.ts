import { expect, test } from 'bun:test';
import { linkParts, noteText, fromRussianLayout, withoutCovered } from './text';

test('noteText strips tags, keeps line breaks', () => {
	expect(noteText('<b>Hi</b><br>you &amp; <tn>me</tn> <script>x</script>')).toBe('Hi\nyou & me x');
});

test('linkParts finds DText and bare links', () => {
	expect(linkParts('full ↓\r\n<https://a.cc/p/1>\r\n"tw":https://x.com/b')).toEqual([
		{ text: 'full ↓\r\n' }, { text: 'https://a.cc/p/1', href: 'https://a.cc/p/1' },
		{ text: '\r\n' }, { text: 'https://x.com/b', href: 'https://x.com/b' }
	]);
});

test('fromRussianLayout', () => {
	expect(fromRussianLayout('сфе_уфкы')).toBe('cat_ears');
	expect(fromRussianLayout('cat')).toBeUndefined();
});

test('withoutCovered hides a site note under an OCR note, keeps the rest', () => {
	const ocr = { x: 0, y: 0, width: 100, height: 100, ocr: true };
	const under = { x: 30, y: 30, width: 20, height: 20, ocr: false }, apart = { x: 200, y: 0, width: 20, height: 20, ocr: false };
	expect(withoutCovered([under, ocr, apart])).toEqual([ocr, apart]);
	expect(withoutCovered([under, apart])).toEqual([under, apart]);
});
