// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createCleaner } from './engine';
import type { Action, Condition, Rule } from './types';

const cleaner = createCleaner(document);

let n = 0;
const rule = (selector: string, action: Action, conditions?: Condition[]): Rule => ({
	id: `r${n++}`,
	name: 'test',
	selector,
	action,
	conditions
});
const run = (html: string, ...rules: Rule[]) => cleaner.run(html, rules);
const out = (html: string, ...rules: Rule[]) => run(html, ...rules).html;

describe('actions', () => {
	it('remove', () => {
		const r = run('<p>a</p><i>x</i><p>b</p>', rule('//i', { type: 'remove' }));
		expect(r.html).toBe('<p>a</p><p>b</p>');
		expect(r.steps[0]).toMatchObject({ matched: 1, changed: 1 });
	});

	it('remove with nested matches only counts what it removed', () => {
		const r = run('<div><div>x</div></div>', rule('//div', { type: 'remove' }));
		expect(r.html).toBe('');
		expect(r.steps[0]).toMatchObject({ matched: 2, changed: 1 });
	});

	it('unwrap keeps children, including nested matches', () => {
		expect(out('<span>a <span>b</span> c</span>', rule('//span', { type: 'unwrap' }))).toBe(
			'a b c'
		);
	});

	it('rename keeps attributes and children', () => {
		expect(out('<b class="x">a<i>b</i></b>', rule('//b', { type: 'rename', to: 'strong' }))).toBe(
			'<strong class="x">a<i>b</i></strong>'
		);
	});

	it('stripAttributes: list with globs, all, except', () => {
		const html = '<a href="/x" class="c" data-a="1" data-b="2">t</a>';
		expect(
			out(html, rule('//a', { type: 'stripAttributes', mode: 'list', names: ['data-*'] }))
		).toBe('<a href="/x" class="c">t</a>');
		expect(out(html, rule('//a', { type: 'stripAttributes', mode: 'all' }))).toBe('<a>t</a>');
		expect(
			out(html, rule('//a', { type: 'stripAttributes', mode: 'except', names: ['href'] }))
		).toBe('<a href="/x">t</a>');
	});

	it('stripAttributes with valueMatches only strips matching values', () => {
		const r = rule('//a', {
			type: 'stripAttributes',
			mode: 'list',
			names: ['href', 'title'],
			valueMatches: '^bad',
			valueFlags: 'i'
		});
		expect(out('<a href="bad:x" title="ok">t</a>', r)).toBe('<a title="ok">t</a>');
	});

	it('removeStyleProps: list, except, drops empty attribute, keeps url(;) intact', () => {
		const style = 'color: red; mso-bidi: 1; background: url(data:image/png;base64,AAA); margin: 0';
		const html = `<p style="${style}">x</p>`;
		expect(
			out(html, rule('//p', { type: 'removeStyleProps', mode: 'list', names: ['mso-*', 'margin'] }))
		).toBe('<p style="color: red; background: url(data:image/png;base64,AAA);">x</p>');
		expect(
			out(
				'<p style="color: red">x</p>',
				rule('//p', { type: 'removeStyleProps', mode: 'list', names: ['color'] })
			)
		).toBe('<p>x</p>');
		expect(
			out(html, rule('//p', { type: 'removeStyleProps', mode: 'except', names: ['color'] }))
		).toBe('<p style="color: red;">x</p>');
	});

	it('removeClasses removes tokens by glob, keeps the rest, drops empty class', () => {
		const r = rule('//*', { type: 'removeClasses', mode: 'list', names: ['mso*', 'SpellE'] });
		expect(out('<p class="MsoNormal">a</p>', r)).toBe('<p>a</p>');
		expect(
			out('<p class="keep  MsoListParagraph\n lead"><span class="SpellE">b</span></p>', r)
		).toBe('<p class="keep lead"><span>b</span></p>');
		expect(out('<p class="x y">a</p>', r)).toBe('<p class="x y">a</p>');
		const keepOnly = rule('//*', { type: 'removeClasses', mode: 'except', names: ['lead'] });
		expect(out('<p class="a lead b">a</p>', keepOnly)).toBe('<p class="lead">a</p>');
	});

	it('removeClasses mode "all" removes every class and the attribute', () => {
		const r = rule('//*', { type: 'removeClasses', mode: 'all' });
		expect(out('<div class="a b"><p class="MsoNormal x">t</p><p id="k">u</p></div>', r)).toBe(
			'<div><p>t</p><p id="k">u</p></div>'
		);
		expect(cleaner.validateRule(r)).toEqual([]);
	});

	it('replaceText: plain is literal, regex supports groups, only touches text', () => {
		expect(
			out(
				'<p title="a.b">a.b $&</p>',
				rule('//p', { type: 'replaceText', find: 'a.b', replace: '$&!' })
			)
		).toBe('<p title="a.b">$&amp;! $&amp;</p>');
		expect(
			out(
				'<p>2020-01-02</p>',
				rule('//p', {
					type: 'replaceText',
					find: '(\\d+)-(\\d+)-(\\d+)',
					replace: '$3/$2/$1',
					regex: true
				})
			)
		).toBe('<p>02/01/2020</p>');
	});

	it('normalizeWhitespace: nbsp, collapse, preserves <pre>, trims element edges', () => {
		const norm = (o: object = {}) => rule('//*', { type: 'normalizeWhitespace', ...o });
		expect(out('<p>a&nbsp;&nbsp; b\n\n c</p>', norm())).toBe('<p>a b c</p>');
		expect(out('<pre>a  b</pre>', norm())).toBe('<pre>a  b</pre>');
		expect(out('<p>  a  </p>', norm({ trim: true }))).toBe('<p>a</p>');
		expect(out('x&nbsp;&nbsp;y', norm())).toBe('x y'); // top-level text is covered by //*
	});

	it('mergeAdjacent merges same tag + attributes, absorbs whitespace gap', () => {
		const m = rule('//strong', { type: 'mergeAdjacent' });
		expect(out('<strong>a</strong><strong>b</strong> <strong>c</strong>', m)).toBe(
			'<strong>ab c</strong>'
		);
		expect(out('<strong class="x">a</strong><strong>b</strong>', m)).toBe(
			'<strong class="x">a</strong><strong>b</strong>'
		);
		expect(out('<strong>a</strong>text<strong>b</strong>', m)).toBe(
			'<strong>a</strong>text<strong>b</strong>'
		);
	});

	it('removeEmpty is bottom-up and keeps media', () => {
		const r = rule('//p | //span | //div', { type: 'removeEmpty' });
		expect(out('<div><p><span>&nbsp;</span></p></div><p>keep</p>', r)).toBe('<p>keep</p>');
		expect(out('<p><img src="a.png"></p>', r)).toBe('<p><img src="a.png"></p>');
		expect(out('<p><br></p>', r)).toBe('');
		expect(out('<p>​</p>', r)).toBe('');
	});
});

describe('conditions', () => {
	const rm = { type: 'remove' } as const;

	it('attr: exists / equals / contains / regex / negate', () => {
		const html = '<p class="a b">1</p><p class="c">2</p><p>3</p>';
		expect(out(html, rule('//p', rm, [{ type: 'attr', name: 'class' }]))).toBe('<p>3</p>');
		expect(out(html, rule('//p', rm, [{ type: 'attr', name: 'class', negate: true }]))).toBe(
			'<p class="a b">1</p><p class="c">2</p>'
		);
		expect(
			out(html, rule('//p', rm, [{ type: 'attr', name: 'class', match: 'equals', value: 'c' }]))
		).toBe('<p class="a b">1</p><p>3</p>');
		expect(
			out(html, rule('//p', rm, [{ type: 'attr', name: 'class', match: 'contains', value: 'b' }]))
		).toBe('<p class="c">2</p><p>3</p>');
		expect(
			out(html, rule('//p', rm, [{ type: 'attr', name: 'cl*', match: 'regex', value: '^[ac]' }]))
		).toBe('<p>3</p>');
	});

	it('text', () => {
		const html = '<p>Hello</p><p>World</p>';
		expect(out(html, rule('//p', rm, [{ type: 'text', pattern: 'hello' }]))).toBe('<p>World</p>');
		expect(
			out(html, rule('//p', rm, [{ type: 'text', pattern: 'hello', caseSensitive: true }]))
		).toBe(html);
		expect(out(html, rule('//p', rm, [{ type: 'text', pattern: '^W', regex: true }]))).toBe(
			'<p>Hello</p>'
		);
	});

	it('empty', () => {
		expect(out('<p>&nbsp;</p><p>x</p>', rule('//p', rm, [{ type: 'empty' }]))).toBe('<p>x</p>');
		expect(out('<p>&nbsp;</p><p>x</p>', rule('//p', rm, [{ type: 'empty', negate: true }]))).toBe(
			'<p>&nbsp;</p>'
		);
	});

	it('styleProp', () => {
		const html = '<p style="color:red; font-weight: bold">a</p><p style="color: blue">b</p>';
		expect(out(html, rule('//p', rm, [{ type: 'styleProp', name: 'font-*' }]))).toBe(
			'<p style="color: blue">b</p>'
		);
		expect(out(html, rule('//p', rm, [{ type: 'styleProp', name: 'color', value: 'BLUE' }]))).toBe(
			'<p style="color:red; font-weight: bold">a</p>'
		);
	});

	it('xpath condition, evaluated from the element', () => {
		const html = '<blockquote><p>q</p></blockquote><p>x</p>';
		expect(out(html, rule('//p', rm, [{ type: 'xpath', expr: 'ancestor::blockquote' }]))).toBe(
			'<blockquote></blockquote><p>x</p>'
		);
	});

	it('conditions are ANDed', () => {
		const html = '<p class="a">1</p><p class="a" id="x">2</p>';
		expect(
			out(
				html,
				rule('//p', rm, [
					{ type: 'attr', name: 'class' },
					{ type: 'attr', name: 'id' }
				])
			)
		).toBe('<p class="a">1</p>');
	});
});

describe('css selectors', () => {
	const css = (selector: string, action: Action, conditions?: Condition[]): Rule => ({
		id: `c${n++}`,
		name: 'test',
		selector,
		selectorType: 'css',
		action,
		conditions
	});

	it('selects with querySelectorAll and runs actions', () => {
		const html = '<p class="a">1</p><div><p>2</p></div>';
		expect(out(html, css('div > p, p.a', { type: 'remove' }))).toBe('<div></div>');
	});

	it('empty selector defaults to * and counts top-level text for text actions', () => {
		expect(out('x&nbsp;<b>y</b>', css('', { type: 'normalizeWhitespace' }))).toBe('x <b>y</b>');
	});

	it('conditions work with css rules and vice versa', () => {
		const html = '<p class="a">1</p><p>2</p>';
		expect(out(html, css('p', { type: 'remove' }, [{ type: 'attr', name: 'class' }]))).toBe(
			'<p>2</p>'
		);
		expect(out(html, rule('//p', { type: 'remove' }, [{ type: 'css', selector: '.a' }]))).toBe(
			'<p>2</p>'
		);
	});

	it('css condition scopes: self / ancestor / descendant', () => {
		const html = '<blockquote><p>q</p></blockquote><p>x</p><div><b>y</b></div>';
		const rm = { type: 'remove' } as const;
		expect(
			out(html, rule('//p', rm, [{ type: 'css', selector: 'blockquote', scope: 'ancestor' }]))
		).toBe('<blockquote></blockquote><p>x</p><div><b>y</b></div>');
		expect(
			out(html, rule('//div', rm, [{ type: 'css', selector: 'b', scope: 'descendant' }]))
		).toBe('<blockquote><p>q</p></blockquote><p>x</p>');
	});

	it('bad css selector (rule or condition) is reported, not thrown', () => {
		expect(cleaner.validateRule(css('p[', { type: 'remove' }))).toHaveLength(1);
		expect(
			cleaner.validateRule(rule('//p', { type: 'remove' }, [{ type: 'css', selector: '(((' }]))
		).toHaveLength(1);
	});
});

describe('engine', () => {
	it('XPath can express things CSS cannot (class token, text content, position)', () => {
		const html = '<p class="lead big">a</p><p class="leader">b</p><p>c</p>';
		const r = rule("//p[contains(concat(' ', normalize-space(@class), ' '), ' lead ')]", {
			type: 'remove'
		});
		expect(out(html, r)).toBe('<p class="leader">b</p><p>c</p>');
	});

	it('empty selector defaults to //*', () => {
		const r = run('<p class="a">x</p>', rule('', { type: 'stripAttributes', mode: 'all' }));
		expect(r.html).toBe('<p>x</p>');
	});

	it('rules run in order and see earlier results', () => {
		const r = run(
			'<b>x</b>',
			rule('//b', { type: 'rename', to: 'strong' }),
			rule('//strong', { type: 'stripAttributes', mode: 'all' })
		);
		expect(r.html).toBe('<strong>x</strong>');
		expect(r.steps.map((s) => s.changed)).toEqual([1, 0]);
	});

	it('bad XPath / bad regex / bad tag are reported per step and do not stop the run', () => {
		const r = run(
			'<p>x</p>',
			rule('//p[', { type: 'remove' }),
			rule('//p', { type: 'replaceText', find: '(', replace: '', regex: true }),
			rule('//p', { type: 'rename', to: '1bad' }),
			rule('//p', { type: 'rename', to: 'div' })
		);
		expect(r.steps.map((s) => !!s.error)).toEqual([true, true, true, false]);
		expect(r.html).toBe('<div>x</div>');
	});

	it('trace records html after each rule; unchanged html is returned verbatim', () => {
		const rules = [rule('//i', { type: 'remove' }), rule('//b', { type: 'remove' })];
		const r = cleaner.run('<b>1</b><i>2</i>', rules, { trace: true });
		expect(r.steps.map((s) => s.html)).toEqual(['<b>1</b>', '']);
		const untouched = '<p>a&nbsp;b</p>';
		const r2 = cleaner.run(untouched, [rule('//zzz', { type: 'remove' })]);
		expect(r2).toMatchObject({ html: untouched, changed: false });
	});

	it('content is inert: scripts are parsed, not run', () => {
		const w = window as unknown as { pwned?: boolean };
		cleaner.run('<img src=x onerror="window.pwned=true"><script>window.pwned=true</script>', []);
		expect(w.pwned).toBeUndefined();
	});

	it('strips the browser\'s "Failed to execute" prefix from error messages', () => {
		for (const msg of cleaner.validateRule(rule('//p[', { type: 'remove' }))) {
			expect(msg).not.toMatch(/^Failed to execute/);
		}
	});

	it('validateRule', () => {
		expect(cleaner.validateRule(rule('//p', { type: 'remove' }))).toEqual([]);
		expect(cleaner.validateRule(rule('//p[', { type: 'remove' }))).toHaveLength(1);
		expect(
			cleaner.validateRule(rule('//p', { type: 'stripAttributes', mode: 'list', names: [] }))
		).toHaveLength(1);
	});
});
