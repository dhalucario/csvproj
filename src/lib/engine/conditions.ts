import type { Condition } from './types';
import { escapeRegExp, globToRegExp, isEmptyElement, parseStyle } from './util';

export type CompiledCondition = (el: Element) => boolean;
/** Compiles an XPath into a function returning the elements it selects from a context node. */
export type XPathCompiler = (expr: string) => (ctx: Node) => Element[];

export function compileCondition(c: Condition, xp: XPathCompiler): CompiledCondition {
	const test = compileInner(c, xp);
	return c.negate ? (el) => !test(el) : test;
}

function compileInner(c: Condition, xp: XPathCompiler): CompiledCondition {
	switch (c.type) {
		case 'attr': {
			const nameRe = globToRegExp(c.name);
			const match = c.match ?? 'exists';
			const value = c.value ?? '';
			const valueRe = match === 'regex' ? new RegExp(value, 'i') : null;
			const testValue = (v: string): boolean => {
				switch (match) {
					case 'exists':
						return true;
					case 'equals':
						return v === value;
					case 'contains':
						return v.includes(value);
					case 'regex':
						return valueRe!.test(v);
				}
			};
			return (el) => {
				for (const a of Array.from(el.attributes)) {
					if (nameRe.test(a.name) && testValue(a.value)) return true;
				}
				return false;
			};
		}
		case 'text': {
			const re = new RegExp(
				c.regex ? c.pattern : escapeRegExp(c.pattern),
				c.caseSensitive ? '' : 'i'
			);
			return (el) => re.test(el.textContent ?? '');
		}
		case 'empty': {
			return isEmptyElement;
		}
		case 'styleProp': {
			const nameRe = globToRegExp(c.name);
			return (el) => {
				const style = el.getAttribute('style');
				if (!style) return false;
				return parseStyle(style).some(
					(d) =>
						nameRe.test(d.name) &&
						(c.value === undefined || d.value.toLowerCase() === c.value.toLowerCase())
				);
			};
		}
		case 'css': {
			const sel = c.selector;
			switch (c.scope ?? 'self') {
				case 'self':
					return (el) => el.matches(sel);
				case 'ancestor':
					return (el) => el.parentElement?.closest(sel) != null;
				case 'descendant':
					return (el) => el.querySelector(sel) !== null;
			}
			break;
		}
		case 'xpath': {
			const select = xp(c.expr);
			return (el) => select(el).length > 0;
		}
	}
}
