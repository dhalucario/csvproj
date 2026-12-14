/** How a list of names is interpreted by strip/remove actions. Names support `*` globs. */
export type NameMode = 'all' | 'list' | 'except';

export type SelectorType = 'xpath' | 'css';

export type Condition = { negate?: boolean } & (
	| {
			/** Element has an attribute whose name matches the glob `name` (and, if given, whose value matches). */
			type: 'attr';
			name: string;
			match?: 'exists' | 'equals' | 'contains' | 'regex';
			value?: string;
	  }
	| { type: 'text'; pattern: string; regex?: boolean; caseSensitive?: boolean }
	/** No visible text (whitespace, &nbsp; and zero-width chars don't count) and no media/form content. */
	| { type: 'empty' }
	/** Inline style declares property `name` (glob), optionally with exactly this value. */
	| { type: 'styleProp'; name: string; value?: string }
	/** XPath evaluated with the element as context node (e.g. `ancestor::blockquote`); true if it selects ≥1 element. */
	| { type: 'xpath'; expr: string }
	/** CSS selector tested against the element itself, one of its ancestors, or its descendants. */
	| { type: 'css'; selector: string; scope?: 'self' | 'ancestor' | 'descendant' }
);

export type Action =
	| { type: 'remove' }
	| { type: 'unwrap' }
	| { type: 'rename'; to: string }
	| {
			type: 'stripAttributes';
			mode: NameMode;
			names?: string[];
			/** Only strip attributes whose value matches this regex. */
			valueMatches?: string;
			valueFlags?: string;
	  }
	| { type: 'removeStyleProps'; mode: NameMode; names?: string[] }
	/** Removes individual class tokens (globs, case-insensitive); drops `class` if none are left. */
	| { type: 'removeClasses'; mode: NameMode; names?: string[] }
	| {
			type: 'replaceText';
			find: string;
			replace: string;
			regex?: boolean;
			caseSensitive?: boolean;
	  }
	| { type: 'normalizeWhitespace'; nbsp?: boolean; collapse?: boolean; trim?: boolean }
	| { type: 'mergeAdjacent' }
	| { type: 'removeEmpty' };

export type ActionType = Action['type'];

export interface Rule {
	id: string;
	name: string;
	description?: string;
	/** What `selector` is: an XPath 1.0 expression or a CSS selector. Defaults to `xpath`. */
	selectorType?: SelectorType;
	/** Selects the target elements. Defaults to `//*` (xpath) or `*` (css). */
	selector: string;
	/** All conditions must hold (AND). */
	conditions?: Condition[];
	action: Action;
}

export interface StepResult {
	ruleId: string;
	/** Elements that matched selector + conditions. */
	matched: number;
	/** Elements / text nodes the action actually modified. */
	changed: number;
	error?: string;
	/** Output after this rule; only present when `trace` is on. */
	html?: string;
}

export interface RunResult {
	html: string;
	steps: StepResult[];
	/** True if any rule changed anything. */
	changed: boolean;
}

export interface RunOptions {
	/** Record the HTML after each rule (for step-through). Costs one serialization per changing rule. */
	trace?: boolean;
}
