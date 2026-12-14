import { diffArrays } from 'diff';

export type SegKind = 'same' | 'del' | 'ins';
export interface Seg {
	text: string;
	kind: SegKind;
}

const BLOCK_OPEN =
	/(?<=.)(?=<(?:p|div|ul|ol|li|h[1-6]|table|thead|tbody|tr|blockquote|hr|section|article|figure)\b)/gi;
const AFTER_BR = /(?<=<br\s*\/?>)(?=.)/gi;

/** Puts block-level tags on their own lines so long cells are readable. Purely cosmetic. */
export function formatHtml(html: string): string {
	return html.replace(BLOCK_OPEN, '\n').replace(AFTER_BR, '\n');
}

/** Splits into tags, whitespace runs and words; diffing these reads like proofreader's marks. */
export function tokenize(s: string): string[] {
	return s.match(/<[^>]*>|\s+|[^<\s]+/g) ?? [];
}

function push(segs: Seg[], text: string, kind: SegKind) {
	const last = segs[segs.length - 1];
	if (last && last.kind === kind) last.text += text;
	else segs.push({ text, kind });
}

/**
 * Token-level diff. `before` carries the kept text and the deletions; `after` carries the kept
 * text and the insertions.
 */
export function diffHtml(before: string, after: string): { before: Seg[]; after: Seg[] } {
	if (before === after) {
		const same: Seg[] = before ? [{ text: before, kind: 'same' }] : [];
		return { before: same, after: same.map((s) => ({ ...s })) };
	}
	const out = { before: [] as Seg[], after: [] as Seg[] };
	for (const part of diffArrays(tokenize(before), tokenize(after))) {
		const text = part.value.join('');
		if (part.added) push(out.after, text, 'ins');
		else if (part.removed) push(out.before, text, 'del');
		else {
			push(out.before, text, 'same');
			push(out.after, text, 'same');
		}
	}
	return out;
}
