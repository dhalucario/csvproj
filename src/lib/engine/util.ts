const globCache = new Map<string, RegExp>();

/** Case-insensitive, anchored glob (`*` only) → RegExp. */
export function globToRegExp(glob: string): RegExp {
	let re = globCache.get(glob);
	if (!re) {
		re = new RegExp(
			'^' + glob.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$',
			'i'
		);
		globCache.set(glob, re);
	}
	return re;
}

export function matchesAnyGlob(name: string, globs: string[]): boolean {
	return globs.some((g) => globToRegExp(g).test(name));
}

export function escapeRegExp(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function isWhitespaceOnly(s: string): boolean {
	return !/[^ \t\n\r\f]/.test(s);
}

export interface StyleDecl {
	name: string;
	value: string;
}

/** Parse an inline style attribute. Respects quotes and parentheses (`url(data:...;base64,...)`). */
export function parseStyle(css: string): StyleDecl[] {
	const parts: string[] = [];
	let depth = 0;
	let quote = '';
	let cur = '';
	for (const ch of css) {
		if (quote) {
			if (ch === quote) quote = '';
		} else if (ch === '"' || ch === "'") quote = ch;
		else if (ch === '(') depth++;
		else if (ch === ')') depth = Math.max(0, depth - 1);
		else if (ch === ';' && depth === 0) {
			parts.push(cur);
			cur = '';
			continue;
		}
		cur += ch;
	}
	parts.push(cur);
	const out: StyleDecl[] = [];
	for (const p of parts) {
		const i = p.indexOf(':');
		if (i < 1) continue;
		const name = p.slice(0, i).trim();
		const value = p.slice(i + 1).trim();
		if (name) out.push({ name, value });
	}
	return out;
}

export function serializeStyle(decls: StyleDecl[]): string {
	return decls.map((d) => `${d.name}: ${d.value};`).join(' ');
}

/** Elements that are content even without text. */
const CONTENT_SELECTOR =
	'img,video,audio,iframe,svg,canvas,object,embed,picture,input,hr,textarea,select,button,math';
const CONTENT_TAGS = new Set(CONTENT_SELECTOR.split(','));

/** No visible text and no media/form content. `<br>` does not count as content. */
export function isEmptyElement(el: Element): boolean {
	if (CONTENT_TAGS.has(el.localName)) return false;
	if (/[^\s\u200b-\u200d\u2060\ufeff]/.test(el.textContent ?? '')) return false;
	return el.querySelector(CONTENT_SELECTOR) === null;
}
