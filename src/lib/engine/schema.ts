import type { Action, Condition, NameMode, Rule, SelectorType } from './types';

/** Thrown for structurally invalid rules. Message is safe to show to the user. */
export class SchemaError extends Error {}

type Obj = Record<string, unknown>;

const fail = (path: string, msg: string): never => {
	throw new SchemaError(`${path}: ${msg}`);
};

function obj(v: unknown, path: string): Obj {
	if (typeof v !== 'object' || v === null || Array.isArray(v)) fail(path, 'expected an object');
	return v as Obj;
}
function str(o: Obj, k: string, path: string): string {
	if (typeof o[k] !== 'string') fail(`${path}.${k}`, 'expected a string');
	return o[k] as string;
}
function optStr(o: Obj, k: string, path: string): string | undefined {
	return o[k] === undefined ? undefined : str(o, k, path);
}
function optBool(o: Obj, k: string, path: string): boolean | undefined {
	if (o[k] === undefined) return undefined;
	if (typeof o[k] !== 'boolean') fail(`${path}.${k}`, 'expected true or false');
	return o[k] as boolean;
}
function oneOf<T extends string>(v: unknown, allowed: readonly T[], path: string): T {
	if (!allowed.includes(v as T)) fail(path, `expected one of ${allowed.join(', ')}`);
	return v as T;
}
function optOneOf<T extends string>(o: Obj, k: string, allowed: readonly T[], path: string) {
	return o[k] === undefined ? undefined : oneOf(o[k], allowed, `${path}.${k}`);
}
function strList(o: Obj, k: string, path: string): string[] | undefined {
	const v = o[k];
	if (v === undefined) return undefined;
	if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) {
		fail(`${path}.${k}`, 'expected a list of strings');
	}
	return v as string[];
}
/** Drops `undefined` values so results compare/serialize cleanly. */
function clean<T extends object>(o: T): T {
	return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

const NAME_MODES = ['all', 'list', 'except'] as const satisfies readonly NameMode[];
const SELECTOR_TYPES = ['xpath', 'css'] as const satisfies readonly SelectorType[];

function parseCondition(v: unknown, path: string): Condition {
	const o = obj(v, path);
	const negate = optBool(o, 'negate', path);
	const type = oneOf(
		o.type,
		['attr', 'text', 'empty', 'styleProp', 'xpath', 'css'] as const,
		`${path}.type`
	);
	switch (type) {
		case 'attr':
			return clean({
				type,
				negate,
				name: str(o, 'name', path),
				match: optOneOf(o, 'match', ['exists', 'equals', 'contains', 'regex'] as const, path),
				value: optStr(o, 'value', path)
			});
		case 'text':
			return clean({
				type,
				negate,
				pattern: str(o, 'pattern', path),
				regex: optBool(o, 'regex', path),
				caseSensitive: optBool(o, 'caseSensitive', path)
			});
		case 'empty':
			return clean({ type, negate });
		case 'styleProp':
			return clean({
				type,
				negate,
				name: str(o, 'name', path),
				value: optStr(o, 'value', path)
			});
		case 'xpath':
			return clean({ type, negate, expr: str(o, 'expr', path) });
		case 'css':
			return clean({
				type,
				negate,
				selector: str(o, 'selector', path),
				scope: optOneOf(o, 'scope', ['self', 'ancestor', 'descendant'] as const, path)
			});
	}
}

function parseAction(v: unknown, path: string): Action {
	const o = obj(v, path);
	const type = oneOf(
		o.type,
		[
			'remove',
			'unwrap',
			'rename',
			'stripAttributes',
			'removeStyleProps',
			'removeClasses',
			'replaceText',
			'normalizeWhitespace',
			'mergeAdjacent',
			'removeEmpty'
		] as const,
		`${path}.type`
	);
	switch (type) {
		case 'remove':
		case 'unwrap':
		case 'mergeAdjacent':
		case 'removeEmpty':
			return { type };
		case 'rename':
			return { type, to: str(o, 'to', path) };
		case 'stripAttributes':
			return clean({
				type,
				mode: oneOf(o.mode, NAME_MODES, `${path}.mode`),
				names: strList(o, 'names', path),
				valueMatches: optStr(o, 'valueMatches', path),
				valueFlags: optStr(o, 'valueFlags', path)
			});
		case 'removeStyleProps':
		case 'removeClasses':
			return clean({
				type,
				mode: oneOf(o.mode, NAME_MODES, `${path}.mode`),
				names: strList(o, 'names', path)
			});
		case 'replaceText':
			return clean({
				type,
				find: str(o, 'find', path),
				replace: str(o, 'replace', path),
				regex: optBool(o, 'regex', path),
				caseSensitive: optBool(o, 'caseSensitive', path)
			});
		case 'normalizeWhitespace':
			return clean({
				type,
				nbsp: optBool(o, 'nbsp', path),
				collapse: optBool(o, 'collapse', path),
				trim: optBool(o, 'trim', path)
			});
	}
}

/**
 * Validates untrusted input and returns a clean copy (unknown properties dropped).
 * Structural only: XPath/CSS/regex syntax is checked by the engine's `validateRule`.
 * Throws `SchemaError`.
 */
export function parseRule(v: unknown, path = 'rule'): Rule {
	const o = obj(v, path);
	const name = str(o, 'name', path).trim();
	if (!name) fail(`${path}.name`, 'must not be empty');
	const conditions = o.conditions;
	if (conditions !== undefined && !Array.isArray(conditions)) {
		fail(`${path}.conditions`, 'expected a list');
	}
	return clean({
		id: str(o, 'id', path),
		name,
		description: optStr(o, 'description', path),
		selectorType: optOneOf(o, 'selectorType', SELECTOR_TYPES, path),
		selector: str(o, 'selector', path),
		conditions: (conditions as unknown[] | undefined)?.map((c, i) =>
			parseCondition(c, `${path}.conditions[${i}]`)
		),
		action: parseAction(o.action, `${path}.action`)
	});
}
