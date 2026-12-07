import { expect, test } from 'bun:test';
import { wrap } from './burnNotes';

const len = (s: string) => s.length; // 1 letter = 1 unit

test('wrap: words at spaces, a long word or text without spaces by letter, new lines kept', () => {
	expect(wrap('one two three', 8, len)).toEqual(['one two', 'three']);
	expect(wrap('今日は雨だね', 4, len)).toEqual(['今日は雨', 'だね']);
	expect(wrap('a\nbb', 8, len)).toEqual(['a', 'bb']);
	expect(wrap('ab verylongword', 5, len)).toEqual(['ab', 'very-', 'long-', 'word']);
});
