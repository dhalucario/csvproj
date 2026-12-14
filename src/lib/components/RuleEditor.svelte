<script lang="ts">
	import { untrack } from 'svelte';
	import { api } from '#lib/api';
	import { getCleaner } from '#lib/cleaner';
	import { diffHtml, formatHtml } from '#lib/diff';
	import type { Action, Condition, NameMode, Rule, SelectorType } from '#lib/engine/types';
	import HtmlDiff from './HtmlDiff.svelte';
	import Icon from './Icon.svelte';

	let {
		rule,
		dirty = $bindable(false),
		onsaved,
		ondeleted,
		oncancel
	}: {
		/** The saved rule, or null to author a new one. */
		rule: Rule | null;
		dirty?: boolean;
		onsaved: (rule: Rule) => void;
		ondeleted: () => void;
		oncancel: () => void;
	} = $props();

	// ---- editing model: flat fields, converted to a Rule on demand ----
	interface CondDraft {
		type: Condition['type'];
		negate: boolean;
		name: string;
		match: 'exists' | 'equals' | 'contains' | 'regex';
		value: string;
		pattern: string;
		regex: boolean;
		caseSensitive: boolean;
		expr: string;
		selector: string;
		scope: 'self' | 'ancestor' | 'descendant';
	}

	const ACTIONS: { type: Action['type']; label: string; help: string }[] = [
		{ type: 'remove', label: 'Remove element', help: 'Deletes the element and everything in it.' },
		{
			type: 'unwrap',
			label: 'Unwrap (keep contents)',
			help: 'Removes the tag but keeps what is inside it.'
		},
		{
			type: 'rename',
			label: 'Rename tag',
			help: 'Changes the tag name, keeping attributes and contents.'
		},
		{
			type: 'stripAttributes',
			label: 'Strip attributes',
			help: 'Removes attributes, such as style or data-*.'
		},
		{
			type: 'removeStyleProps',
			label: 'Remove style properties',
			help: 'Removes individual inline CSS properties.'
		},
		{
			type: 'removeClasses',
			label: 'Remove classes',
			help: 'Removes class names and drops an emptied class attribute.'
		},
		{
			type: 'replaceText',
			label: 'Replace text',
			help: 'Find and replace in text only, never in tags.'
		},
		{
			type: 'normalizeWhitespace',
			label: 'Normalize whitespace',
			help: 'Turns &nbsp; into spaces and collapses runs of spaces.'
		},
		{
			type: 'mergeAdjacent',
			label: 'Merge adjacent siblings',
			help: 'Joins neighbouring identical tags, like two <strong> in a row.'
		},
		{
			type: 'removeEmpty',
			label: 'Remove if empty',
			help: 'Removes elements with no text and no images or other media.'
		}
	];
	const CONDS: { type: Condition['type']; label: string }[] = [
		{ type: 'attr', label: 'has attribute' },
		{ type: 'text', label: 'text matches' },
		{ type: 'empty', label: 'is empty' },
		{ type: 'styleProp', label: 'has style property' },
		{ type: 'xpath', label: 'XPath matches' },
		{ type: 'css', label: 'CSS selector matches' }
	];

	const newCond = (type: Condition['type'] = 'attr'): CondDraft => ({
		type,
		negate: false,
		name: '',
		match: 'exists',
		value: '',
		pattern: '',
		regex: false,
		caseSensitive: false,
		expr: '',
		selector: '',
		scope: 'self'
	});

	const list = (s: string) =>
		s
			.split(',')
			.map((x) => x.trim())
			.filter(Boolean);

	// svelte-ignore state_referenced_locally
	const init = rule;
	const a0 = init?.action;
	const asList = (a: Action | undefined) =>
		a && 'names' in a && a.names ? a.names.join(', ') : '';

	let name = $state(init?.name ?? '');
	let description = $state(init?.description ?? '');
	let selectorType = $state<SelectorType>(init?.selectorType ?? 'xpath');
	let selector = $state(init?.selector ?? '');
	let conds = $state<CondDraft[]>(
		(init?.conditions ?? []).map((c) => ({
			...newCond(c.type),
			negate: !!c.negate,
			...(c.type === 'attr'
				? { name: c.name, match: c.match ?? 'exists', value: c.value ?? '' }
				: {}),
			...(c.type === 'text'
				? { pattern: c.pattern, regex: !!c.regex, caseSensitive: !!c.caseSensitive }
				: {}),
			...(c.type === 'styleProp' ? { name: c.name, value: c.value ?? '' } : {}),
			...(c.type === 'xpath' ? { expr: c.expr } : {}),
			...(c.type === 'css' ? { selector: c.selector, scope: c.scope ?? 'self' } : {})
		}))
	);

	let actionType = $state<Action['type']>(a0?.type ?? 'remove');
	let to = $state(a0?.type === 'rename' ? a0.to : '');
	let mode = $state<NameMode>(
		a0 &&
			(a0.type === 'stripAttributes' ||
				a0.type === 'removeStyleProps' ||
				a0.type === 'removeClasses')
			? a0.mode
			: 'list'
	);
	let namesText = $state(asList(a0));
	let valueMatches = $state(a0?.type === 'stripAttributes' ? (a0.valueMatches ?? '') : '');
	let find = $state(a0?.type === 'replaceText' ? a0.find : '');
	let replace = $state(a0?.type === 'replaceText' ? a0.replace : '');
	let regex = $state(a0?.type === 'replaceText' ? !!a0.regex : false);
	let caseSensitive = $state(a0?.type === 'replaceText' ? a0.caseSensitive !== false : true);
	let nbsp = $state(a0?.type === 'normalizeWhitespace' ? a0.nbsp !== false : true);
	let collapse = $state(a0?.type === 'normalizeWhitespace' ? a0.collapse !== false : true);
	let trim = $state(a0?.type === 'normalizeWhitespace' ? !!a0.trim : false);

	function buildAction(): Action {
		switch (actionType) {
			case 'rename':
				return { type: 'rename', to };
			case 'stripAttributes':
				return {
					type: 'stripAttributes',
					mode,
					...(mode !== 'all' ? { names: list(namesText) } : {}),
					...(valueMatches ? { valueMatches, valueFlags: 'i' } : {})
				};
			case 'removeStyleProps':
			case 'removeClasses':
				return { type: actionType, mode, ...(mode !== 'all' ? { names: list(namesText) } : {}) };
			case 'replaceText':
				return { type: 'replaceText', find, replace, regex, caseSensitive };
			case 'normalizeWhitespace':
				return { type: 'normalizeWhitespace', nbsp, collapse, trim };
			default:
				return { type: actionType };
		}
	}

	function buildCond(c: CondDraft): Condition {
		const negate = c.negate ? { negate: true } : {};
		switch (c.type) {
			case 'attr':
				return {
					type: 'attr',
					...negate,
					name: c.name,
					...(c.match !== 'exists' ? { match: c.match, value: c.value } : {})
				};
			case 'text':
				return {
					type: 'text',
					...negate,
					pattern: c.pattern,
					regex: c.regex,
					caseSensitive: c.caseSensitive
				};
			case 'styleProp':
				return {
					type: 'styleProp',
					...negate,
					name: c.name,
					...(c.value ? { value: c.value } : {})
				};
			case 'xpath':
				return { type: 'xpath', ...negate, expr: c.expr };
			case 'css':
				return { type: 'css', ...negate, selector: c.selector, scope: c.scope };
			default:
				return { type: 'empty', ...negate };
		}
	}

	const draft = $derived<Rule>({
		id: init?.id ?? '',
		name: name.trim(),
		...(description.trim() ? { description: description.trim() } : {}),
		selectorType,
		selector: selector.trim(),
		...(conds.length ? { conditions: conds.map(buildCond) } : {}),
		action: buildAction()
	});

	const saved = JSON.stringify(untrack(() => draft));
	$effect(() => {
		dirty = JSON.stringify(draft) !== saved;
	});

	const problems = $derived.by(() => {
		const out: string[] = [];
		if (!draft.name) out.push('Give the rule a name.');
		if (!draft.selector) out.push('Enter a selector.');
		out.push(...getCleaner().validateRule(draft));
		conds.forEach((c, i) => {
			if (c.type === 'attr' && !c.name.trim())
				out.push(`Condition ${i + 1}: enter an attribute name.`);
			if (c.type === 'text' && !c.pattern)
				out.push(`Condition ${i + 1}: enter the text to look for.`);
			if (c.type === 'styleProp' && !c.name.trim())
				out.push(`Condition ${i + 1}: enter a property name.`);
			if (c.type === 'xpath' && !c.expr.trim()) out.push(`Condition ${i + 1}: enter an XPath.`);
			if (c.type === 'css' && !c.selector.trim()) out.push(`Condition ${i + 1}: enter a selector.`);
		});
		if (actionType === 'replaceText' && !find) out.push('Enter the text to find.');
		if (actionType === 'rename' && !to.trim()) out.push('Enter the new tag name.');
		return [...new Set(out)];
	});

	// ---- try it ----
	const DEFAULT_SAMPLE =
		'<p class="MsoNormal" style="margin:0"><span style="font-size:12pt"><b>Hand-thrown</b> mug</span>&nbsp;<o:p></o:p></p>\n<p>&nbsp;</p>\n<p onclick="track()">Dishwasher <i>safe</i>.</p>';
	let sample = $state(DEFAULT_SAMPLE);
	try {
		sample = localStorage.getItem('csvproj:sample') ?? DEFAULT_SAMPLE;
	} catch {
		/* storage unavailable */
	}
	$effect(() => {
		try {
			localStorage.setItem('csvproj:sample', sample);
		} catch {
			/* ignore */
		}
	});
	const test = $derived.by(() => {
		if (problems.length) return null;
		const res = getCleaner().run(sample, [draft]);
		return { res, diff: diffHtml(formatHtml(sample), formatHtml(res.html)) };
	});

	// A new rule starts quiet: problems appear once the person has started typing.
	let touched = $state(!!init);

	// ---- save / delete ----
	let busy = $state(false);
	let error = $state('');
	let confirmDelete = $state(false);

	async function save() {
		busy = true;
		error = '';
		try {
			const out = init
				? await api().rules.update(draft)
				: await api().rules.create({ ...draft, id: undefined });
			onsaved(out);
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}
	async function remove() {
		if (!init) return;
		busy = true;
		try {
			await api().rules.remove(init.id);
			ondeleted();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
			busy = false;
		}
	}

	const help = $derived(ACTIONS.find((a) => a.type === actionType)?.help ?? '');
	const SELECTOR_HINT = $derived(
		selectorType === 'xpath'
			? 'XPath, e.g. //p, //a[@href], //*[name()="o:p"]'
			: 'CSS selector, e.g. p, a[href], div > span.lead'
	);
</script>

<form
	class="editor"
	oninput={() => (touched = true)}
	onchange={() => (touched = true)}
	onsubmit={(e) => {
		e.preventDefault();
		if (!problems.length) void save();
	}}
>
	<h2>{init ? 'Edit rule' : 'New rule'}</h2>

	<div class="cols">
		<div class="main">
			<section class="first">
				<div class="field">
					<label for="r-name">Name</label>
					<input
						id="r-name"
						type="text"
						bind:value={name}
						placeholder="e.g. Remove empty paragraphs"
					/>
				</div>
				<div class="field">
					<label for="r-desc">Description <span class="muted">(optional)</span></label>
					<input id="r-desc" type="text" bind:value={description} />
				</div>
			</section>

			<section>
				<h3>Find elements</h3>
				<div class="row">
					<div class="segmented" role="radiogroup" aria-label="Selector language">
						<label>
							<input type="radio" name="stype" value="xpath" bind:group={selectorType} />XPath
						</label>
						<label>
							<input type="radio" name="stype" value="css" bind:group={selectorType} />CSS
						</label>
					</div>
				</div>
				<div class="field">
					<label for="r-sel" class="sr-only">Selector</label>
					<input
						id="r-sel"
						class="mono"
						type="text"
						bind:value={selector}
						placeholder={selectorType === 'xpath' ? '//p' : 'p'}
						aria-describedby="sel-hint"
						spellcheck="false"
						autocomplete="off"
					/>
					<p class="hint" id="sel-hint">{SELECTOR_HINT}</p>
				</div>
			</section>

			<section>
				<h3>Only when… <span class="muted">(optional, all must be true)</span></h3>
				{#each conds as c, i (i)}
					<div class="cond">
						<label class="inline"><input type="checkbox" bind:checked={c.negate} />not</label>
						<select bind:value={c.type} aria-label="Condition {i + 1} type">
							{#each CONDS as o (o.type)}<option value={o.type}>{o.label}</option>{/each}
						</select>
						{#if c.type === 'attr'}
							<input
								class="mono"
								type="text"
								bind:value={c.name}
								placeholder="class  (supports *)"
								aria-label="Attribute name"
							/>
							<select bind:value={c.match} aria-label="Attribute value test">
								<option value="exists">exists</option>
								<option value="equals">equals</option>
								<option value="contains">contains</option>
								<option value="regex">matches regex</option>
							</select>
							{#if c.match !== 'exists'}
								<input class="mono" type="text" bind:value={c.value} aria-label="Attribute value" />
							{/if}
						{:else if c.type === 'text'}
							<input type="text" bind:value={c.pattern} aria-label="Text" />
							<label class="inline"><input type="checkbox" bind:checked={c.regex} />regex</label>
							<label class="inline">
								<input type="checkbox" bind:checked={c.caseSensitive} />case
							</label>
						{:else if c.type === 'styleProp'}
							<input
								class="mono"
								type="text"
								bind:value={c.name}
								placeholder="font-size  (supports *)"
								aria-label="Property"
							/>
							<input
								class="mono"
								type="text"
								bind:value={c.value}
								placeholder="any value"
								aria-label="Value"
							/>
						{:else if c.type === 'xpath'}
							<input
								class="mono"
								type="text"
								bind:value={c.expr}
								placeholder="ancestor::blockquote"
								aria-label="XPath"
							/>
						{:else if c.type === 'css'}
							<select bind:value={c.scope} aria-label="Where to look">
								<option value="self">on the element</option>
								<option value="ancestor">on an ancestor</option>
								<option value="descendant">on a descendant</option>
							</select>
							<input
								class="mono"
								type="text"
								bind:value={c.selector}
								placeholder="blockquote"
								aria-label="CSS selector"
							/>
						{/if}
						<button
							type="button"
							class="icon quiet"
							aria-label="Remove condition {i + 1}"
							onclick={() => conds.splice(i, 1)}
						>
							<Icon name="x" />
						</button>
					</div>
				{/each}
				<button type="button" class="small" onclick={() => conds.push(newCond())}>
					<Icon name="plus" size={14} /> Add condition
				</button>
			</section>

			<section>
				<h3>Then</h3>
				<div class="field">
					<label for="r-act" class="sr-only">Action</label>
					<select id="r-act" bind:value={actionType}>
						{#each ACTIONS as a (a.type)}<option value={a.type}>{a.label}</option>{/each}
					</select>
					<p class="hint">{help}</p>
				</div>

				{#if actionType === 'rename'}
					<div class="field">
						<label for="a-to">New tag name</label><input
							id="a-to"
							class="mono"
							type="text"
							bind:value={to}
							placeholder="strong"
						/>
					</div>
				{:else if actionType === 'stripAttributes' || actionType === 'removeStyleProps' || actionType === 'removeClasses'}
					<div class="field">
						<div class="segmented" role="radiogroup" aria-label="Which to remove">
							<label><input type="radio" name="mode" value="list" bind:group={mode} />Listed</label>
							<label>
								<input type="radio" name="mode" value="except" bind:group={mode} />All except listed
							</label>
							<label><input type="radio" name="mode" value="all" bind:group={mode} />All</label>
						</div>
					</div>
					{#if mode !== 'all'}
						<div class="field">
							<label for="a-names">
								Names, comma separated <span class="muted">(* works as a wildcard)</span>
							</label>
							<input
								id="a-names"
								class="mono"
								type="text"
								bind:value={namesText}
								placeholder={actionType === 'stripAttributes'
									? 'style, data-*'
									: actionType === 'removeClasses'
										? 'Mso*, WordSection*'
										: 'mso-*, margin'}
							/>
						</div>
					{/if}
					{#if actionType === 'stripAttributes'}
						<div class="field">
							<label for="a-vm">
								Only when the value matches this regex <span class="muted">(optional)</span>
							</label>
							<input
								id="a-vm"
								class="mono"
								type="text"
								bind:value={valueMatches}
								placeholder="^javascript:"
							/>
						</div>
					{/if}
				{:else if actionType === 'replaceText'}
					<div class="two">
						<div class="field">
							<label for="a-find">Find</label><input
								id="a-find"
								class="mono"
								type="text"
								bind:value={find}
							/>
						</div>
						<div class="field">
							<label for="a-rep">Replace with</label><input
								id="a-rep"
								class="mono"
								type="text"
								bind:value={replace}
							/>
						</div>
					</div>
					<div class="row">
						<label class="inline">
							<input type="checkbox" bind:checked={regex} />Regular expression
						</label>
						<label class="inline">
							<input type="checkbox" bind:checked={caseSensitive} />Match case
						</label>
					</div>
				{:else if actionType === 'normalizeWhitespace'}
					<div class="row">
						<label class="inline">
							<input type="checkbox" bind:checked={nbsp} />&amp;nbsp; to space
						</label>
						<label class="inline">
							<input type="checkbox" bind:checked={collapse} />Collapse runs of spaces
						</label>
						<label class="inline">
							<input type="checkbox" bind:checked={trim} />Trim element edges
						</label>
					</div>
				{/if}
			</section>
		</div>
		<section class="try">
			<h3>Try it</h3>
			<div class="field">
				<label for="r-sample">Sample HTML <span class="muted">(only this rule runs)</span></label>
				<textarea id="r-sample" class="mono" rows="4" bind:value={sample} spellcheck="false"
				></textarea>
			</div>
			{#if test}
				<p class="hint num">
					Matched <strong>{test.res.steps[0].matched}</strong>, changed
					<strong class="count">{test.res.steps[0].changed}</strong>.
				</p>
				<div class="panes">
					<div>
						<h3>Before</h3>
						<pre><HtmlDiff segs={test.diff.before} side="before" /></pre>
					</div>
					<div>
						<h3>After</h3>
						<pre><HtmlDiff segs={test.diff.after} side="after" /></pre>
					</div>
				</div>
			{:else}
				<p class="hint">
					{touched
						? 'Fix the problems below to see a result.'
						: 'Name the rule and enter a selector to see a result.'}
				</p>
			{/if}
		</section>
	</div>

	<footer class="bar">
		{#if touched && problems.length}
			<ul class="problems" role="status">
				{#each problems as p (p)}<li class="error">{p}</li>{/each}
			</ul>
		{/if}
		{#if error}<p class="error" role="alert">{error}</p>{/if}
		<div class="buttons">
			<button
				class="primary"
				type="submit"
				disabled={busy || problems.length > 0 || (!!init && !dirty)}
			>
				{init ? 'Save changes' : 'Create rule'}
			</button>
			{#if !init}
				<button type="button" onclick={oncancel}>Cancel</button>
			{:else if dirty}
				<span class="muted">Unsaved changes</span>
			{/if}
			<span class="grow"></span>
			{#if init}
				{#if confirmDelete}
					<button type="button" class="danger" onclick={() => void remove()} disabled={busy}>
						Delete rule
					</button>
					<button type="button" class="quiet" onclick={() => (confirmDelete = false)}>
						Cancel
					</button>
				{:else}
					<button type="button" class="quiet danger" onclick={() => (confirmDelete = true)}>
						<Icon name="trash" /> Delete
					</button>
				{/if}
			{/if}
		</div>
	</footer>
</form>

<style>
	.editor {
		display: grid;
		gap: 0;
		max-width: 76rem;
	}
	.cols {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 27rem);
		gap: var(--space-6);
		align-items: start;
	}
	.try {
		position: sticky;
		top: 0;
		border-top: 1px solid var(--rule);
	}
	.first {
		border-top: 1px solid var(--rule);
	}
	.editor > h2 {
		margin-bottom: var(--space-4);
	}
	section {
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4) 0 var(--space-5);
		border-top: 1px solid var(--rule);
	}
	section > h3 {
		font-size: var(--text-md);
		color: var(--ink);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-4);
		align-items: center;
	}
	.two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
	}
	.cond {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		align-items: center;
		padding: var(--space-2) 0;
		border-bottom: 1px solid var(--rule);
	}
	.cond input[type='text'] {
		width: auto;
		flex: 1 1 10rem;
	}
	.cond select {
		width: auto;
	}
	.panes {
		display: grid;
		gap: var(--space-3);
	}
	pre {
		padding: var(--space-3);
		border: 1px solid var(--rule-strong);
		border-radius: var(--radius);
		min-height: 4rem;
		max-height: 14rem;
		overflow: auto;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		line-height: 1.5;
	}
	.bar {
		position: sticky;
		bottom: 0;
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3) 0 var(--space-4);
		background: var(--paper);
		border-top: 1px solid var(--ink);
	}
	.problems {
		list-style: none;
		padding: 0;
	}
	.buttons {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}
	.grow {
		flex: 1;
	}
</style>
