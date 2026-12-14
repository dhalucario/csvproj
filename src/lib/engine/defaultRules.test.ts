// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createCleaner } from './engine';
import { defaultRules } from './defaultRules';

const cleaner = createCleaner(document);
const clean = (html: string) => cleaner.run(html, defaultRules).html;

describe('default rules', () => {
	it('are all valid and have unique ids', () => {
		for (const r of defaultRules) expect(cleaner.validateRule(r), r.id).toEqual([]);
		expect(new Set(defaultRules.map((r) => r.id)).size).toBe(defaultRules.length);
	});

	it('strip dangerous content', () => {
		expect(
			clean('<p onclick="x()">a</p><script>alert(1)</script><iframe src="//e"></iframe>')
		).toBe('<p>a</p>');
		expect(clean('<a href="javascript:alert(1)">x</a>')).toBe('<a>x</a>');
		expect(clean('<a href=" \tJaVa\nScRiPt:alert(1)">x</a>')).toBe('<a>x</a>');
		expect(clean('<a href="vbscript:x">x</a>')).toBe('<a>x</a>');
		expect(clean('<a href="https://example.com/javascript:">x</a>')).toBe(
			'<a href="https://example.com/javascript:">x</a>'
		);
	});

	it('clean up typical WYSIWYG output', () => {
		const dirty =
			'<p style="margin:0"><span style="font-size:12pt"><b>Hello</b></span><b> world</b>&nbsp;</p>' +
			'<p>&nbsp;</p><p><o:p></o:p></p><div><span> </span></div>';
		expect(clean(dirty)).toBe('<p><strong>Hello world</strong></p>');
	});

	it('remove Microsoft Office classes but keep others', () => {
		expect(clean('<p class="MsoNormal">a</p>')).toBe('<p>a</p>');
		expect(clean('<p class="MsoListParagraph lead"><span class="SpellE">b</span></p>')).toBe(
			'<p class="lead">b</p>'
		);
		expect(clean('<div class="WordSection1"><p class="MsoNormal">x</p></div>')).toBe(
			'<div><p>x</p></div>'
		);
	});

	it('leave clean HTML alone', () => {
		const html =
			'<h2>Title</h2><p>Some <em>text</em> with a <a href="/x">link</a>.</p><ul><li>one</li></ul>';
		expect(clean(html)).toBe(html);
	});
});
