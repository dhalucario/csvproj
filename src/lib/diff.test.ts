import { describe, expect, it } from 'vitest';
import { diffHtml, formatHtml, tokenize } from './diff';

describe('formatHtml', () => {
	it('starts block tags on new lines but keeps closing tags attached', () => {
		expect(formatHtml('<p>a</p><p>b<br>c</p><ul><li>x</li></ul>')).toBe(
			'<p>a</p>\n<p>b<br>\nc</p>\n<ul>\n<li>x</li></ul>'
		);
		expect(formatHtml('<p>&nbsp;</p>')).toBe('<p>&nbsp;</p>');
	});
	it('leaves inline-only html alone', () => {
		expect(formatHtml('a <b>b</b> c')).toBe('a <b>b</b> c');
	});
});

describe('diffHtml', () => {
	it('is a no-op diff for identical input', () => {
		const d = diffHtml('<p>a</p>', '<p>a</p>');
		expect(d.before).toEqual([{ text: '<p>a</p>', kind: 'same' }]);
		expect(d.after).toEqual(d.before);
	});

	it('marks removed tokens on the before side and inserted on the after side', () => {
		const d = diffHtml('<p class="x">Hi <b>there</b></p>', '<p>Hi <strong>there</strong></p>');
		expect(d.before.filter((s) => s.kind === 'del').map((s) => s.text)).toEqual([
			'<p class="x">',
			'<b>',
			'</b>'
		]);
		expect(d.after.filter((s) => s.kind === 'ins').map((s) => s.text)).toEqual([
			'<p>',
			'<strong>',
			'</strong>'
		]);
		// Reassembling each side reproduces its input exactly.
		expect(d.before.map((s) => s.text).join('')).toBe('<p class="x">Hi <b>there</b></p>');
		expect(d.after.map((s) => s.text).join('')).toBe('<p>Hi <strong>there</strong></p>');
	});

	it('handles empty sides', () => {
		expect(diffHtml('', '').before).toEqual([]);
		expect(diffHtml('<p>x</p>', '').before).toEqual([{ text: '<p>x</p>', kind: 'del' }]);
		expect(diffHtml('', '<p>x</p>').after).toEqual([{ text: '<p>x</p>', kind: 'ins' }]);
	});
});

describe('tokenize', () => {
	it('splits tags, words and whitespace', () => {
		expect(tokenize('<p a="1 2">hi  there</p>')).toEqual([
			'<p a="1 2">',
			'hi',
			'  ',
			'there',
			'</p>'
		]);
	});
});
