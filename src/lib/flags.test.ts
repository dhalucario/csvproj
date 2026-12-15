// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { defaultRules } from '#lib/engine/index';
import { createCleaner } from '#lib/engine/index';
import { analyze } from './flags';

const all = new Set(defaultRules.map((r) => r.id));
const kinds = (before: string, after: string, enabled = all) =>
	analyze(before, after, enabled).map((f) => f.kind);

const LONG = 'The quick brown fox jumps over the lazy dog and keeps on running';

describe('analyze', () => {
	it('stays quiet when nothing changed and nothing is left over', () => {
		expect(kinds('<p>a</p>', '<p>a</p>')).toEqual([]);
	});

	it('still reports junk in a cell no rule touched', () => {
		const html = '<p><font color="red">hello</font></p>';
		expect(analyze(html, html, all)).toEqual([{ kind: 'debris', detail: '<font> tags left' }]);
	});

	it('does not flag ordinary cleaning', () => {
		expect(
			kinds(`<p style="margin:0"><b>${LONG}</b></p>`, `<p><strong>${LONG}</strong></p>`)
		).toEqual([]);
	});

	it('flags removed text', () => {
		const f = analyze(`<p>${LONG}</p><p>${LONG}</p>`, `<p>${LONG}</p>`, all);
		expect(f).toEqual([{ kind: 'text-lost', detail: 'lost 50% of the text' }]);
	});

	it('flags empty output', () => {
		expect(kinds(`<p>${LONG}</p>`, '')).toEqual(['empty']);
		expect(kinds('<p>hi</p>', '')).toEqual(['empty']);
	});

	it('ignores short cells for loss, and script/style text', () => {
		expect(kinds('<p>ab</p><p>cd</p>', '<p>ab</p>')).toEqual([]);
		expect(
			kinds(`<p>${LONG}</p><script>track("${LONG}${LONG}")</script>`, `<p>${LONG}</p>`)
		).toEqual([]);
	});

	it('flags words that ran together', () => {
		expect(kinds(`<p>${LONG}</p>`, `<p>${LONG.replace(/ /g, '')}</p>`)).toEqual(['words-fused']);
	});

	it('flags lost links, images and tables, but not stripped javascript: links', () => {
		expect(
			analyze(
				`<a href="/x">${LONG}</a><img src="i"><a href="/y">b</a>`,
				`${LONG}<img src="i">`,
				all
			)
		).toEqual([{ kind: 'media-lost', detail: '2 links removed' }]);
		expect(
			kinds(`<img src="i"><table><tr><td>${LONG}</td></tr></table>`, `<p>${LONG}</p><img src="i">`)
		).toEqual(['media-lost']);
		expect(kinds('<a href="javascript:alert(1)">a</a>', '<a>a</a>')).toEqual([]);
	});

	it('flags leftover debris only for rules that are running', () => {
		const after = `<p style="x"><span class="MsoNormal">${LONG}</span></p>`;
		expect(analyze(`<p>${LONG}!</p>`, after, all)[0].detail).toBe(
			'inline styles left, Office classes left'
		);
		const without = new Set([...all].filter((id) => id !== 'default-strip-inline-styles'));
		expect(analyze(`<p>${LONG}!</p>`, after, without)[0].detail).toBe('Office classes left');
		expect(kinds(`<p>${LONG}!</p>`, after, new Set())).toEqual([]);
	});

	it('flags nbsp, empty paragraphs and font tags left behind', () => {
		const d = analyze('<x>1</x>', '<p>&nbsp;</p><p></p><font>a</font>', all)[0].detail;
		expect(d).toContain('non-breaking spaces left');
		expect(d).toContain('empty paragraphs left');
		expect(d).toContain('<font> tags left');
		expect(kinds('<x>1</x>', '<p><img src="i"></p>1')).toEqual([]);
	});
});

describe('default ruleset', () => {
	const cleaner = createCleaner(document);
	const flagged = (html: string) => analyze(html, cleaner.run(html, defaultRules).html, all);

	it('leaves typical WYSIWYG output unflagged', () => {
		expect(
			flagged(
				`<div><p>&nbsp;</p><p class="MsoNormal" style="margin:0cm"><span style="font-size:12pt"><b>${LONG}</b>&nbsp;</span></p></div>` +
					`<ul><li class="MsoListParagraph">${LONG}</li></ul><script>x()</script>`
			)
		).toEqual([]);
	});
});
