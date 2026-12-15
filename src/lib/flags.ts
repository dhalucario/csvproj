/**
 * "Needs a look" checks: compares a cell before and after cleaning and reports signs that the
 * rules probably did something unintended, or left known junk behind.
 *
 * Thresholds are constants on purpose: there is no settings screen. Turning a debris check off
 * is done by turning off the rule it belongs to (checks for a rule that is off or deleted are
 * skipped).
 */

export type FlagKind = 'empty' | 'text-lost' | 'words-fused' | 'media-lost' | 'debris';

export interface Flag {
	kind: FlagKind;
	/** Short, human-readable reason, e.g. "lost 62% of the text". */
	detail: string;
}

/** Fraction of the visible text that may disappear before a row is flagged. */
export const TEXT_LOSS_LIMIT = 0.3;
/** Cells with less text than this (characters, ignoring whitespace) are too short to judge. */
export const MIN_TEXT = 20;

/** Elements that end a line of text, so their text never runs into the next one. */
const BREAKS = 'p,div,li,ul,ol,br,h1,h2,h3,h4,h5,h6,tr,td,th,table,blockquote,pre,hr';

const SCRIPT_URL = /^(javascript|vbscript):/i;

interface Snapshot {
	/** Visible text with all whitespace removed (for loss comparison). */
	compact: string;
	words: number;
	links: number;
	images: number;
	tables: number;
	root: ParentNode;
}

let tpl: HTMLTemplateElement | undefined;

/** Parses into an inert <template>: nothing runs or loads. */
function parse(html: string): ParentNode {
	tpl ??= document.createElement('template');
	tpl.innerHTML = html;
	return tpl.content;
}

function snapshot(html: string, ignoreRemovable: boolean): Snapshot {
	const root = parse(html);
	// Removing script/style text is the point of the safety rule, so it never counts as loss.
	if (ignoreRemovable) root.querySelectorAll('script,style,noscript').forEach((e) => e.remove());
	// textContent glues blocks together ("one</p><p>two" reads "onetwo"); a space after each keeps
	// the words apart so only real whitespace loss is noticed.
	root.querySelectorAll(BREAKS).forEach((e) => e.after(' '));
	const text = (root.textContent ?? '').replace(/[\u00a0\u200b-\u200d\ufeff]/g, ' ');
	// Browsers ignore leading control characters and spaces in URLs, so "java\tscript:" still runs.
	const links = [...root.querySelectorAll('a[href]')].filter(
		// eslint-disable-next-line no-control-regex
		(a) => !SCRIPT_URL.test((a.getAttribute('href') ?? '').replace(/[\u0000-\u0020]/g, ''))
	).length;
	return {
		compact: text.replace(/\s+/g, ''),
		words: text.split(/\s+/).filter(Boolean).length,
		links,
		images: root.querySelectorAll('img').length,
		tables: root.querySelectorAll('table').length,
		root
	};
}

interface DebrisCheck {
	/** The default rule that cleans this up; the check is skipped when that rule is not running. */
	rule: string;
	label: string;
	found: (root: ParentNode, html: string) => boolean;
}

const MEDIA = 'img,video,audio,iframe,object,embed,svg,canvas,input';

const DEBRIS: DebrisCheck[] = [
	{
		rule: 'default-strip-inline-styles',
		label: 'inline styles left',
		found: (r) => r.querySelector('[style]') !== null
	},
	{
		rule: 'default-remove-mso-classes',
		label: 'Office classes left',
		found: (r) =>
			[...r.querySelectorAll('[class]')].some((e) =>
				[...e.classList].some((c) => /^(mso|wordsection)/i.test(c))
			)
	},
	{
		rule: 'default-remove-office-tags',
		label: 'Office tags left',
		found: (r) => [...r.querySelectorAll('*')].some((e) => e.localName.includes(':'))
	},
	{
		rule: 'default-normalize-whitespace',
		label: 'non-breaking spaces left',
		found: (_r, html) => html.includes('&nbsp;')
	},
	{
		rule: 'default-remove-empty',
		label: 'empty paragraphs left',
		found: (r) =>
			[...r.querySelectorAll('p')].some(
				(p) => !(p.textContent ?? '').replace(/[\s\u00a0\u200b]/g, '') && !p.querySelector(MEDIA)
			)
	},
	{
		rule: 'default-unwrap-bare-spans',
		label: '<font> tags left',
		found: (r) => r.querySelector('font') !== null
	}
];

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/**
 * @param enabledRules ids of the rules that ran; debris checks for other rules are skipped.
 */
export function analyze(before: string, after: string, enabledRules: ReadonlySet<string>): Flag[] {
	const flags: Flag[] = [];
	// The two snapshots share one parser, so `after` must be taken last: its nodes are the ones
	// the debris checks below still read.
	const same = before === after;
	const b = same ? undefined : snapshot(before, true);
	// A cell no rule touched can't have lost anything, but it can still hold junk the rules missed.
	const a = snapshot(after, false);

	if (!b) {
		// nothing to compare
	} else if (b.compact && !a.compact) {
		flags.push({ kind: 'empty', detail: 'all text removed' });
	} else if (b.compact.length >= MIN_TEXT) {
		const lost = (b.compact.length - a.compact.length) / b.compact.length;
		if (lost > TEXT_LOSS_LIMIT) {
			flags.push({ kind: 'text-lost', detail: `lost ${Math.round(lost * 100)}% of the text` });
		} else if (a.compact === b.compact && a.words < b.words) {
			flags.push({ kind: 'words-fused', detail: 'words run together' });
		}
	}

	const missing: string[] = [];
	if (b && a.links < b.links) missing.push(plural(b.links - a.links, 'link'));
	if (b && a.images < b.images) missing.push(plural(b.images - a.images, 'image'));
	if (b && a.tables < b.tables) missing.push(plural(b.tables - a.tables, 'table'));
	if (missing.length) flags.push({ kind: 'media-lost', detail: `${missing.join(', ')} removed` });

	const left = DEBRIS.filter((d) => enabledRules.has(d.rule) && d.found(a.root, after)).map(
		(d) => d.label
	);
	if (left.length) flags.push({ kind: 'debris', detail: left.join(', ') });

	return flags;
}
