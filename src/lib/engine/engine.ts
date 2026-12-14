import { compileAction, type CompiledAction } from './actions';
import { compileCondition, type CompiledCondition, type XPathCompiler } from './conditions';
import type { Rule, RunOptions, RunResult, StepResult } from './types';

interface Compiled {
	select: (ctx: Node) => Element[];
	all: boolean;
	conditions: CompiledCondition[];
	action: CompiledAction;
}

/** Browsers prefix DOM exceptions with "Failed to execute 'x' on 'Y': "; users don't need that. */
const friendly = (e: unknown): string =>
	(e instanceof Error ? e.message : String(e)).replace(
		/^Failed to execute '[^']*' on '[^']*': /,
		''
	);

const TAG_NAME = /^[a-z][a-z0-9-]*(:[a-z][a-z0-9-]*)?$/i;

/**
 * Creates a cleaner bound to a DOM implementation (`doc.implementation` is used to make a scratch
 * HTML document; its content is inert: scripts never run, images never load).
 *
 * Fragments are parsed in `<body>` context, so table-only fragments (`<tr>…`) lose their cells.
 *
 * Browser: `createCleaner(document)`. Tests: jsdom's `document`.
 * Note: `DOMParser`/`document` don't exist in Web Workers.
 */
export function createCleaner(doc: Document) {
	const cache = new WeakMap<Rule, Compiled | Error>();
	const scratch = doc.implementation.createHTMLDocument('');

	// XPath expressions aren't bound to a document, so one compiled expression works on any fragment.
	const xp: XPathCompiler = (expr) => {
		const compiled = doc.createExpression(expr); // throws on syntax errors
		return (ctx) => {
			const snap = compiled.evaluate(ctx, 7 /* ORDERED_NODE_SNAPSHOT_TYPE */, null);
			const out: Element[] = [];
			for (let i = 0; i < snap.snapshotLength; i++) {
				const n = snap.snapshotItem(i);
				if (n && n.nodeType === 1) out.push(n as Element);
			}
			return out;
		};
	};

	function compile(rule: Rule): Compiled {
		let c = cache.get(rule);
		if (!c) {
			try {
				const isCss = rule.selectorType === 'css';
				const expr = rule.selector?.trim() || (isCss ? '*' : '//*');
				let select: (ctx: Node) => Element[];
				if (isCss) {
					doc.createDocumentFragment().querySelector(expr); // throws on a bad selector
					select = (ctx) => Array.from((ctx as Element).querySelectorAll(expr));
				} else {
					select = xp(expr);
				}
				for (const cond of rule.conditions ?? []) {
					if (cond.type === 'css') doc.createDocumentFragment().querySelector(cond.selector);
				}
				if (rule.action.type === 'rename' && !TAG_NAME.test(rule.action.to.trim())) {
					throw new Error(`Invalid tag name "${rule.action.to}"`);
				}
				c = {
					select,
					all: expr === (isCss ? '*' : '//*'),
					conditions: (rule.conditions ?? []).map((c) => compileCondition(c, xp)),
					action: compileAction(rule.action)
				};
			} catch (e) {
				c = new Error(friendly(e));
			}
			cache.set(rule, c);
		}
		if (c instanceof Error) throw c;
		return c;
	}

	/** Returns a list of problems with the rule (empty if valid). */
	function validateRule(rule: Rule): string[] {
		const errors: string[] = [];
		try {
			compile(rule);
		} catch (e) {
			errors.push(friendly(e));
		}
		const a = rule.action;
		if (
			(a.type === 'stripAttributes' ||
				a.type === 'removeStyleProps' ||
				a.type === 'removeClasses') &&
			a.mode !== 'all'
		) {
			if (!a.names?.length) errors.push('Name list is empty');
		}
		return errors;
	}

	/** Run rules, in the given order, over one HTML fragment. */
	function run(html: string, rules: Rule[], opts: RunOptions = {}): RunResult {
		const root = scratch.body;
		root.innerHTML = html;
		const steps: StepResult[] = [];
		let anyChanged = false;
		let lastHtml: string | undefined;

		for (const rule of rules) {
			const step: StepResult = { ruleId: rule.id, matched: 0, changed: 0 };
			try {
				const c = compile(rule);
				// `//…` paths start at the document, so exclude <html>/<head>/<body> and anything outside root.
				const targets = c
					.select(root)
					.filter((el) => el !== root && root.contains(el))
					.filter((el) => c.conditions.every((test) => test(el)));
				step.matched = targets.length;
				if (targets.length > 0 || rule.action.type === 'normalizeWhitespace') {
					step.changed = c.action(targets, { root, all: c.all });
				}
			} catch (e) {
				step.error = friendly(e);
			}
			if (step.changed > 0) {
				anyChanged = true;
				lastHtml = undefined;
			}
			if (opts.trace) {
				lastHtml ??= root.innerHTML;
				step.html = lastHtml;
			}
			steps.push(step);
		}
		const result = anyChanged ? root.innerHTML : html;
		root.innerHTML = '';
		return { html: result, steps, changed: anyChanged };
	}

	return { run, validateRule };
}

export type Cleaner = ReturnType<typeof createCleaner>;
