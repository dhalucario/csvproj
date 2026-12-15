import type { Rule } from './types';

/** Allows tabs/newlines inside a scheme name, as browsers do (`java\tscript:`). */
const spaced = (word: string) => word.split('').join('[\\t\\n\\r]*');
const DANGEROUS_URL = `^[\\x00-\\x20]*(?:${spaced('javascript')}|${spaced('vbscript')})[\\t\\n\\r]*:`;

/**
 * Seed rules, in execution order. The first group is safety; the rest is typical WYSIWYG/CMS cleanup.
 * They're ordinary rules: editable, and can be disabled per project.
 */
export const defaultRules: Rule[] = [
	// --- safety ---
	{
		id: 'default-remove-dangerous-elements',
		name: 'Remove scripts, styles and embeds',
		description: 'Removes <script>, <style>, <iframe>, <object>, <embed>.',
		selector: '//script | //style | //iframe | //object | //embed',
		action: { type: 'remove' }
	},
	{
		id: 'default-strip-event-handlers',
		name: 'Strip event-handler attributes',
		description: 'Removes onclick, onload, onerror, … from every element.',
		selector: '//*',
		action: { type: 'stripAttributes', mode: 'list', names: ['on*'] }
	},
	{
		id: 'default-strip-script-urls',
		name: 'Strip javascript: URLs',
		description:
			'Removes href/src/action/… attributes whose value is a javascript: or vbscript: URL.',
		selector: '//*',
		action: {
			type: 'stripAttributes',
			mode: 'list',
			names: ['href', 'src', 'action', 'formaction', 'xlink:href', 'poster', 'data', 'background'],
			valueMatches: DANGEROUS_URL,
			valueFlags: 'i'
		}
	},
	// --- cleanup ---
	{
		id: 'default-remove-office-tags',
		name: 'Remove Office <o:p> tags',
		selector: "//*[name()='o:p']",
		action: { type: 'remove' }
	},
	{
		id: 'default-strip-inline-styles',
		name: 'Strip inline styles',
		selector: '//*[@style]',
		action: { type: 'stripAttributes', mode: 'list', names: ['style'] }
	},
	{
		id: 'default-remove-mso-classes',
		name: 'Remove Microsoft Office classes',
		description:
			'Removes Word/Outlook classes such as MsoNormal, MsoListParagraph, WordSection1, SpellE and GramE. Other classes are kept.',
		selector: '//*[@class]',
		action: {
			type: 'removeClasses',
			mode: 'list',
			names: ['Mso*', 'WordSection*', 'SpellE', 'GramE']
		}
	},
	{
		id: 'default-strip-data-attributes',
		name: 'Strip data-* attributes',
		description:
			'Removes data-teams, data-contrast and other data-* attributes that editors and paste leave behind. <img> is skipped because lazy-loaded images keep their real URL in data-src.',
		selector: '//*[not(self::img)]',
		action: { type: 'stripAttributes', mode: 'list', names: ['data-*'] }
	},
	{
		id: 'default-strip-empty-attributes',
		name: 'Strip empty attributes',
		description:
			'Removes class, style, id and title when their value is blank (class=""). alt is left alone: an empty alt is meaningful.',
		selector: '//*[@class or @style or @id or @title]',
		action: {
			type: 'stripAttributes',
			mode: 'list',
			names: ['class', 'style', 'id', 'title'],
			valueMatches: '^\\s*$'
		}
	},
	{
		id: 'default-strip-list-type',
		name: 'Strip type from bullet lists',
		description:
			'Removes type="disc" and friends from <ul>. Numbered lists keep theirs, because type="a" changes the numbering.',
		selector: '//ul[@type]',
		action: { type: 'stripAttributes', mode: 'list', names: ['type'] }
	},
	{
		id: 'default-rename-b',
		name: 'Rename <b> to <strong>',
		selector: '//b',
		action: { type: 'rename', to: 'strong' }
	},
	{
		id: 'default-rename-i',
		name: 'Rename <i> to <em>',
		selector: '//i',
		action: { type: 'rename', to: 'em' }
	},
	{
		id: 'default-unwrap-bare-spans',
		name: 'Unwrap attribute-less <span>/<font>',
		selector: '//span | //font',
		conditions: [{ type: 'attr', name: '*', negate: true }],
		action: { type: 'unwrap' }
	},
	{
		id: 'default-normalize-whitespace',
		name: 'Normalize &nbsp; and whitespace',
		description: 'Turns non-breaking spaces into spaces and collapses runs of whitespace.',
		selector: '//*',
		action: { type: 'normalizeWhitespace', nbsp: true, collapse: true }
	},
	{
		id: 'default-trim-block-edges',
		name: 'Trim whitespace at block edges',
		description: 'Removes leading/trailing spaces inside paragraphs, headings, list items, …',
		selector:
			'//p | //div | //h1 | //h2 | //h3 | //h4 | //h5 | //h6 | //li | //td | //th | //blockquote',
		action: { type: 'normalizeWhitespace', nbsp: false, collapse: false, trim: true }
	},
	{
		id: 'default-remove-empty',
		name: 'Remove empty elements',
		selector:
			'//p | //div | //span | //strong | //em | //u | //h1 | //h2 | //h3 | //h4 | //h5 | //h6',
		action: { type: 'removeEmpty' }
	},
	{
		id: 'default-merge-adjacent-inline',
		name: 'Merge adjacent identical inline tags',
		selector: '//strong | //em | //u',
		action: { type: 'mergeAdjacent' }
	}
];
