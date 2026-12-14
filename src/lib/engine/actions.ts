import type { Action, NameMode } from './types';
import {
	escapeRegExp,
	isEmptyElement,
	isWhitespaceOnly,
	matchesAnyGlob,
	parseStyle,
	serializeStyle
} from './util';

export interface ActionContext {
	/** The element holding the parsed fragment (a scratch document's <body>). */
	root: Element;
	/** True when the rule targets every element (`//*`); text actions then also cover top-level text. */
	all: boolean;
}

/** Applies an action to the (already filtered) targets. Returns how many things changed. */
export type CompiledAction = (targets: Element[], ctx: ActionContext) => number;

const attached = (el: Element, ctx: ActionContext) => ctx.root.contains(el);

function keepName(mode: NameMode, names: string[], name: string): boolean {
	// returns true if `name` should be REMOVED
	switch (mode) {
		case 'all':
			return true;
		case 'list':
			return matchesAnyGlob(name, names);
		case 'except':
			return !matchesAnyGlob(name, names);
	}
}

/** Direct child text nodes of targets; for `//*` rules also the fragment's own top-level text. */
function textNodes(targets: Element[], ctx: ActionContext): Text[] {
	const out: Text[] = [];
	const add = (parent: Node) => {
		for (let n = parent.firstChild; n; n = n.nextSibling) if (n.nodeType === 3) out.push(n as Text);
	};
	if (ctx.all) add(ctx.root);
	for (const el of targets) add(el);
	return out;
}

const PRESERVE_WS = 'pre,code,textarea,script,style';

export function compileAction(action: Action): CompiledAction {
	switch (action.type) {
		case 'remove':
			return (targets, ctx) => {
				let n = 0;
				for (const el of targets) {
					if (!attached(el, ctx)) continue;
					el.remove();
					n++;
				}
				return n;
			};

		case 'unwrap':
			return (targets, ctx) => {
				let n = 0;
				for (const el of targets) {
					if (!attached(el, ctx)) continue;
					const parent = el.parentNode!;
					while (el.firstChild) parent.insertBefore(el.firstChild, el);
					el.remove();
					n++;
				}
				return n;
			};

		case 'rename': {
			const to = action.to.trim().toLowerCase();
			return (targets, ctx) => {
				let n = 0;
				for (const el of targets) {
					if (!attached(el, ctx) || el.localName === to) continue;
					const next = el.ownerDocument.createElement(to);
					for (const a of Array.from(el.attributes)) {
						try {
							next.setAttribute(a.name, a.value);
						} catch {
							/* attribute name not valid on a new element; drop it */
						}
					}
					while (el.firstChild) next.appendChild(el.firstChild);
					el.replaceWith(next);
					n++;
				}
				return n;
			};
		}

		case 'stripAttributes': {
			const names = action.names ?? [];
			const valueRe = action.valueMatches
				? new RegExp(action.valueMatches, action.valueFlags ?? '')
				: null;
			return (targets) => {
				let n = 0;
				for (const el of targets) {
					let removed = false;
					for (const a of Array.from(el.attributes)) {
						if (!keepName(action.mode, names, a.name)) continue;
						if (valueRe && !valueRe.test(a.value)) continue;
						el.removeAttribute(a.name);
						removed = true;
					}
					if (removed) n++;
				}
				return n;
			};
		}

		case 'removeStyleProps': {
			const names = action.names ?? [];
			return (targets) => {
				let n = 0;
				for (const el of targets) {
					const style = el.getAttribute('style');
					if (style === null) continue;
					const decls = parseStyle(style);
					const kept = decls.filter((d) => !keepName(action.mode, names, d.name));
					if (kept.length === decls.length) continue;
					if (kept.length === 0) el.removeAttribute('style');
					else el.setAttribute('style', serializeStyle(kept));
					n++;
				}
				return n;
			};
		}

		case 'removeClasses': {
			const names = action.names ?? [];
			return (targets) => {
				let n = 0;
				for (const el of targets) {
					const cls = el.getAttribute('class');
					if (cls === null) continue;
					const tokens = cls.split(/[ \t\n\r\f]+/).filter(Boolean);
					const kept = tokens.filter((c) => !keepName(action.mode, names, c));
					if (kept.length === tokens.length) continue;
					if (kept.length === 0) el.removeAttribute('class');
					else el.setAttribute('class', kept.join(' '));
					n++;
				}
				return n;
			};
		}

		case 'replaceText': {
			if (action.find === '') return () => 0;
			const re = new RegExp(
				action.regex ? action.find : escapeRegExp(action.find),
				'g' + (action.caseSensitive === false ? 'i' : '')
			);
			// Non-regex replacements are literal: escape `$` so `$&` etc. aren't interpreted.
			const replacement = action.regex ? action.replace : action.replace.replace(/\$/g, '$$$$');
			return (targets, ctx) => {
				let n = 0;
				for (const t of textNodes(targets, ctx)) {
					const next = t.data.replace(re, replacement);
					if (next !== t.data) {
						t.data = next;
						n++;
					}
				}
				return n;
			};
		}

		case 'normalizeWhitespace': {
			const { nbsp = true, collapse = true, trim = false } = action;
			return (targets, ctx) => {
				let n = 0;
				for (const t of textNodes(targets, ctx)) {
					if (t.parentElement?.closest(PRESERVE_WS)) continue;
					let s = t.data;
					if (nbsp) s = s.replace(/\u00a0/g, ' ');
					if (collapse) s = s.replace(/[ \t\n\r\f]+/g, ' ');
					if (s !== t.data) {
						t.data = s;
						n++;
					}
				}
				if (trim) {
					const holders: Node[] = targets.slice();
					if (ctx.all) holders.push(ctx.root);
					for (const h of holders) {
						if (h.nodeType === 1 && (h as Element).closest(PRESERVE_WS)) continue;
						const first = h.firstChild;
						if (first?.nodeType === 3) {
							const s = (first as Text).data.replace(/^[ \t\n\r\f]+/, '');
							if (s !== (first as Text).data) {
								(first as Text).data = s;
								n++;
							}
						}
						const last = h.lastChild;
						if (last?.nodeType === 3) {
							const s = (last as Text).data.replace(/[ \t\n\r\f]+$/, '');
							if (s !== (last as Text).data) {
								(last as Text).data = s;
								n++;
							}
						}
					}
				}
				return n;
			};
		}

		case 'mergeAdjacent': {
			const attrKey = (el: Element) =>
				Array.from(el.attributes)
					.map((a) => `${a.name}=${a.value}`)
					.sort()
					.join('\0');
			return (targets, ctx) => {
				let n = 0;
				const targetSet = new Set(targets);
				for (const el of targets) {
					if (!attached(el, ctx)) continue;
					const key = attrKey(el);
					for (;;) {
						let next = el.nextSibling;
						const gap: Node[] = [];
						while (next && next.nodeType === 3 && isWhitespaceOnly((next as Text).data)) {
							gap.push(next);
							next = next.nextSibling;
						}
						if (
							!next ||
							next.nodeType !== 1 ||
							(next as Element).localName !== el.localName ||
							attrKey(next as Element) !== key ||
							!targetSet.has(next as Element)
						)
							break;
						for (const g of gap) el.appendChild(g);
						while (next.firstChild) el.appendChild(next.firstChild);
						(next as Element).remove();
						n++;
					}
					el.normalize();
				}
				return n;
			};
		}

		case 'removeEmpty':
			// Bottom-up, so parents emptied by removing their children go in the same pass.
			return (targets, ctx) => {
				let n = 0;
				for (const el of targets.slice().reverse()) {
					if (!attached(el, ctx) || !isEmptyElement(el)) continue;
					el.remove();
					n++;
				}
				return n;
			};
	}
}
