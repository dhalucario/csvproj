<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { SvelteSet } from 'svelte/reactivity';
	import { api } from '#lib/api';
	import { getCleaner } from '#lib/cleaner';
	import { parseCsv } from '#lib/csv';
	import { diffHtml, formatHtml } from '#lib/diff';
	import { buildCleanCsv, download } from '#lib/export';
	import { ProjectRun } from '#lib/run.svelte';
	import HtmlDiff from '#lib/components/HtmlDiff.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import VirtualList from '#lib/components/VirtualList.svelte';
	import type { Project } from '#lib/projects';
	import type { Rule } from '#lib/engine/types';

	// The page keys this component on the project id, so these props never change for an instance.
	let {
		project,
		rules: allRules,
		source
	}: { project: Project; rules: Rule[]; source: string } = $props();

	// svelte-ignore state_referenced_locally
	const parsed = parseCsv(source, project.csv.delimiter);
	// svelte-ignore state_referenced_locally
	const run = new ProjectRun(parsed.headers, parsed.rows, project.htmlColumns);
	const keyColumn = parsed.headers.findIndex((h) => !project.htmlColumns.includes(h));

	// ---------- rules on/off ----------
	// svelte-ignore state_referenced_locally
	const disabled = new SvelteSet(project.disabledRuleIds);
	const enabledRules = $derived(allRules.filter((r) => !disabled.has(r.id)));

	async function persist() {
		try {
			await api().projects.update(project.id, { disabledRuleIds: [...disabled] });
			saveError = '';
		} catch (e) {
			saveError = e instanceof Error ? e.message : String(e);
		}
	}
	let saveTimer: ReturnType<typeof setTimeout>;
	let saveError = $state('');
	function toggle(id: string) {
		if (disabled.has(id)) disabled.delete(id);
		else disabled.add(id);
		clearTimeout(saveTimer);
		saveTimer = setTimeout(() => void persist(), 300);
	}

	let first = true;
	let runTimer: ReturnType<typeof setTimeout>;
	$effect(() => {
		const rules = enabledRules;
		untrack(() => {
			clearTimeout(runTimer);
			if (first) {
				first = false;
				void run.start(rules);
			} else runTimer = setTimeout(() => void run.start(rules), 150);
		});
	});
	onDestroy(() => {
		clearTimeout(runTimer);
		clearTimeout(saveTimer);
		run.cancel();
	});

	// ---------- filtering ----------
	let view = $state<'all' | 'changed' | 'unchanged' | 'flagged'>('all');
	let ruleFilter = $state<string | null>(null);

	const indices = $derived.by(() => {
		void run.version;
		const out: number[] = [];
		for (let i = 0; i < run.rows.length; i++) {
			const processed = i < run.done;
			if (ruleFilter && !(processed && run.touchedBy(i, ruleFilter))) continue;
			if (view === 'changed' && !(processed && run.rowChanges[i] > 0)) continue;
			if (view === 'unchanged' && !(processed && run.rowChanges[i] === 0)) continue;
			if (view === 'flagged' && !(processed && run.rowFlags[i])) continue;
			out.push(i);
		}
		return out;
	});

	let selPos = $state(0);
	// A new filter is a new list: start at its first row.
	$effect(() => {
		void view;
		void ruleFilter;
		untrack(() => {
			selPos = 0;
		});
	});
	const selRow = $derived(indices[Math.min(selPos, indices.length - 1)] ?? -1);

	const changedRows = $derived.by(() => {
		void run.version;
		let n = 0;
		for (let i = 0; i < run.done; i++) if (run.rowChanges[i] > 0) n++;
		return n;
	});

	const flaggedRows = $derived.by(() => {
		void run.version;
		let n = 0;
		for (let i = 0; i < run.done; i++) if (run.rowFlags[i]) n++;
		return n;
	});

	/** First reason for a flagged row, with the column when there is more than one. */
	function why(i: number): string {
		const fl = run.rowFlags[i];
		if (!fl) return '';
		const first = fl[0];
		const where = project.htmlColumns.length > 1 ? ` in ${first.column}` : '';
		const more = fl.length > 1 ? ` (+${fl.length - 1})` : '';
		return `${first.detail}${where}${more}`;
	}

	function skipToRows(e: Event) {
		e.preventDefault();
		document.querySelector<HTMLElement>('#rows-list [role=listbox]')?.focus();
	}

	// ---------- row display ----------
	let col = $state(0);
	const rowKey = (i: number) => (keyColumn >= 0 ? (parsed.rows[i]?.[keyColumn] ?? '') : '');
	const fmt = new Intl.NumberFormat('en');

	// ---------- detail + step-through ----------
	let step = $state<number | null>(null);
	$effect(() => {
		void selRow;
		void col;
		step = null;
	});

	const trace = $derived.by(() => {
		const rules = run.rules;
		if (selRow < 0 || rules.length === 0) return null;
		const original = run.cell(selRow, col);
		return { original, ...getCleaner().run(original, rules, { trace: true }) };
	});
	const activeSteps = $derived(
		trace
			? trace.steps
					.map((s, j) => ({ ...s, j, rule: run.rules[j] }))
					.filter((s) => s.changed > 0 || s.error)
			: []
	);
	const detail = $derived.by(() => {
		if (!trace) return null;
		let before = trace.original;
		let after = trace.html;
		if (step !== null) {
			const s = trace.steps[step];
			before = step === 0 ? trace.original : (trace.steps[step - 1].html ?? trace.original);
			after = s.html ?? after;
		}
		return diffHtml(formatHtml(before), formatHtml(after));
	});
	const stepPos = $derived(step === null ? -1 : activeSteps.findIndex((s) => s.j === step));
	function stepBy(d: number) {
		if (!activeSteps.length) return;
		const next = stepPos + d;
		step =
			next < 0
				? d < 0
					? null
					: activeSteps[0].j
				: (activeSteps[Math.min(next, activeSteps.length - 1)]?.j ?? null);
	}

	// ---------- export ----------
	function exportCsv() {
		const text = buildCleanCsv(
			parsed.headers,
			parsed.rows,
			project.htmlColumns,
			(i, c) => run.cleaned[i]?.[project.htmlColumns.indexOf(c)] ?? '',
			parsed.delimiter
		);
		download(`${project.name.replace(/[^\w.-]+/g, '-')}-clean.csv`, text);
	}

	const ruleName = (id: string) => allRules.find((r) => r.id === id)?.name ?? id;
</script>

<div class="project">
	<a class="skip" href="#rows-list" onclick={skipToRows}>Skip to rows</a>
	<header class="top">
		<div class="title">
			<nav aria-label="Breadcrumb">
				<a href={resolve('/')}>Projects</a><Icon name="chevron-right" size={12} />
			</nav>
			<h1>{project.name}</h1>
			<p class="muted num">
				{fmt.format(run.rows.length)} rows ·
				{#if run.running}
					cleaning {Math.round(run.progress * 100)}%
				{:else}
					<span class="count">{fmt.format(changedRows)}</span> changed
				{/if}
			</p>
		</div>
		{#if run.running}
			<progress value={run.progress} max="1" aria-label="Cleaning progress"></progress>
		{/if}
		<div class="head-actions">
			<a
				class="button icon quiet"
				href={resolve('/projects/[id]/settings', { id: project.id })}
				aria-label="Project settings"
				title="Project settings"
			>
				<Icon name="settings" />
			</a>
			<button class="primary" onclick={exportCsv} disabled={run.running}>
				<Icon name="download" /> Export CSV
			</button>
		</div>
	</header>

	{#if saveError}
		<div class="banner" role="alert">
			<Icon name="alert" /> Couldn't save rule settings: {saveError}
		</div>
	{/if}

	<div class="body">
		<!-- rules -->
		<aside aria-label="Rules">
			<div class="rail-head">
				<h2>Rules</h2>
				<span class="muted num">{enabledRules.length} of {allRules.length} on</span>
			</div>
			<ul class="rules">
				{#each allRules as r (r.id)}
					{@const on = !disabled.has(r.id)}
					{@const st = run.stats[r.id]}
					<li class:off={!on}>
						<label class="tick">
							<input
								type="checkbox"
								checked={on}
								onchange={() => toggle(r.id)}
								aria-label="Enable {r.name}"
							/>
						</label>
						<button
							class="rule-name"
							aria-pressed={ruleFilter === r.id}
							disabled={!on}
							title={r.description ?? r.name}
							onclick={() => (ruleFilter = ruleFilter === r.id ? null : r.id)}
						>
							<span class="nm">{r.name}</span>
							{#if on && st}
								<span class={st.changed ? 'count' : 'faint'}>{fmt.format(st.changed)}</span>
							{/if}
						</button>
						{#if on && st?.error}
							<p class="error rule-error"><Icon name="alert" size={14} /> {st.error}</p>
						{/if}
					</li>
				{/each}
			</ul>
			<p class="hint rail-foot">
				Numbers are changes made across all rows. Select a rule to list only the rows it touched.
			</p>
		</aside>

		<!-- rows -->
		<section class="rows" aria-label="Rows">
			<div class="rows-bar">
				<div class="segmented" role="radiogroup" aria-label="Show rows">
					{#each [['all', 'All'], ['changed', 'Changed'], ['unchanged', 'Unchanged'], ['flagged', 'Needs a look']] as [v, l] (v)}
						<label>
							<input
								type="radio"
								name="view"
								value={v}
								bind:group={view}
							/>{l}{#if v === 'flagged' && flaggedRows > 0}
								<span class="num tab-count">{fmt.format(flaggedRows)}</span>{/if}
						</label>
					{/each}
				</div>
				{#if ruleFilter}
					<button class="small" onclick={() => (ruleFilter = null)}>
						Rule: {ruleName(ruleFilter)}
						<Icon name="x" size={12} />
					</button>
				{/if}
				<span class="muted num count-shown">{fmt.format(indices.length)} shown</span>
			</div>
			<div class="grid head" aria-hidden="true">
				<span>Row</span><span>Before</span><span>After</span><span class="r">Changes</span>
			</div>
			<div class="list" id="rows-list">
				<VirtualList
					resetKey={`${view}|${ruleFilter}`}
					count={indices.length}
					rowHeight={64}
					bind:selected={selPos}
					label="Rows, before and after cleaning"
				>
					{#snippet row(p: number)}
						{@const i = indices[p]}
						{@const ready = i < run.done}
						{@const d = ready ? diffHtml(run.cell(i, col), run.cleaned[i][col]) : null}
						<div class="grid cell">
							<span class="rn num">
								{fmt.format(i + 1)}
								<small class="muted">{rowKey(i)}</small>
							</span>
							{#if d}
								<span class="snip"><HtmlDiff segs={d.before} side="before" /></span>
								<span class="snip"><HtmlDiff segs={d.after} side="after" plain /></span>
								<span class="r changes">
									{#if run.rowChanges[i] > 0}
										<span class="count">
											<Icon name="deleatur" size={14} />
											{run.rowChanges[i]}
										</span>
									{:else}
										<span class="faint">none</span>
									{/if}
									{#if run.rowFlags[i]}
										<span class="why">{why(i)}</span>
									{/if}
								</span>
							{:else}
								<span class="snip muted">Waiting for rules to run…</span><span></span><span></span>
							{/if}
						</div>
					{/snippet}
					{#snippet empty()}
						<p class="empty">
							{#if run.running && indices.length === 0}
								Cleaning rows…
							{:else}
								No rows match. Try “All”, or clear the rule filter.
							{/if}
						</p>
					{/snippet}
				</VirtualList>
			</div>
		</section>

		<!-- detail -->
		<section class="detail" aria-label="Row detail">
			{#if selRow < 0 || !trace || !detail}
				<p class="empty">Select a row to see exactly what changed.</p>
			{:else}
				<div class="detail-head">
					<h2>Row {fmt.format(selRow + 1)} <span class="muted">{rowKey(selRow)}</span></h2>
					{#if project.htmlColumns.length > 1}
						<div class="segmented" role="radiogroup" aria-label="HTML column">
							{#each project.htmlColumns as c, k (c)}
								<label><input type="radio" name="col" value={k} bind:group={col} />{c}</label>
							{/each}
						</div>
					{:else}
						<span class="muted mono">{project.htmlColumns[0]}</span>
					{/if}
				</div>

				{#if run.rowFlags[selRow]}
					<ul class="flags" aria-label="Why this row needs a look">
						{#each run.rowFlags[selRow] ?? [] as f, n (n)}
							<li>
								{f.detail}{#if project.htmlColumns.length > 1}
									in <span class="mono">{f.column}</span>{/if}
							</li>
						{/each}
					</ul>
				{/if}

				<div class="panes">
					<div class="pane">
						<h3>{step === null ? 'Before' : `Before step ${stepPos + 1}`}</h3>
						<pre><HtmlDiff segs={detail.before} side="before" /></pre>
					</div>
					<div class="pane">
						<h3>{step === null ? 'After, all rules' : `After step ${stepPos + 1}`}</h3>
						<pre><HtmlDiff segs={detail.after} side="after" /></pre>
					</div>
				</div>

				<div class="steps">
					<div class="steps-head">
						<h3>Steps</h3>
						{#if activeSteps.length}
							<div class="stepper">
								<button
									class="icon small"
									onclick={() => stepBy(-1)}
									aria-label="Previous step"
									disabled={step === null}
								>
									<Icon name="prev" />
								</button>
								<span class="num muted">
									{step === null ? 'All' : `${stepPos + 1} of ${activeSteps.length}`}
								</span>
								<button
									class="icon small"
									onclick={() => stepBy(1)}
									aria-label="Next step"
									disabled={stepPos >= activeSteps.length - 1}
								>
									<Icon name="next" />
								</button>
							</div>
						{/if}
					</div>
					{#if activeSteps.length === 0}
						<p class="hint">No enabled rule changed this cell.</p>
					{:else}
						<ol>
							<li>
								<button class="stepbtn" aria-pressed={step === null} onclick={() => (step = null)}>
									<span>All changes together</span>
								</button>
							</li>
							{#each activeSteps as s, n (s.j)}
								<li>
									<button class="stepbtn" aria-pressed={step === s.j} onclick={() => (step = s.j)}>
										<span class="sn num">{n + 1}</span>
										<span class="nm">{s.rule.name}</span>
										{#if s.error}
											<span class="error"><Icon name="alert" size={14} /></span>
										{:else}
											<span class="count">{s.changed}</span>
										{/if}
									</button>
								</li>
							{/each}
						</ol>
					{/if}
				</div>
			{/if}
		</section>
	</div>
</div>

<style>
	.project {
		display: grid;
		grid-template-rows: auto auto minmax(0, 1fr);
		height: 100%;
	}
	.top {
		display: flex;
		align-items: center;
		gap: var(--space-5);
		padding: var(--space-3) var(--space-5);
		border-bottom: 1px solid var(--rule);
	}
	.title {
		margin-right: auto;
	}
	.title nav {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		font-size: var(--text-sm);
		color: var(--graphite);
	}
	.title nav a {
		text-decoration: none;
	}
	.title nav a:hover {
		text-decoration: underline;
	}
	progress {
		width: 160px;
		height: 6px;
		accent-color: var(--pencil);
	}
	.banner {
		margin: var(--space-3) var(--space-5) 0;
	}
	.body {
		display: grid;
		grid-template-columns: 17.5rem minmax(0, 1fr) minmax(24rem, 38%);
		min-height: 0;
	}
	.body > * {
		min-height: 0;
	}

	@media (max-width: 1400px) {
		.body {
			grid-template-columns: 15rem minmax(0, 1fr) minmax(22rem, 32%);
		}
		.grid {
			grid-template-columns: 4.25rem minmax(0, 1fr) minmax(0, 1fr) 4rem;
			column-gap: var(--space-2);
			padding: 0 var(--space-3);
		}
	}

	/* rail */
	aside {
		overflow: auto;
		border-right: 1px solid var(--rule);
		background: var(--panel);
		padding: var(--space-4) var(--space-3);
	}
	.rail-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		padding: 0 var(--space-2) var(--space-3);
	}
	.rail-head span {
		font-size: var(--text-sm);
	}
	.rules {
		list-style: none;
		padding: 0;
	}
	.rules li {
		display: grid;
		grid-template-columns: 24px minmax(0, 1fr);
		column-gap: var(--space-2);
		align-items: center;
		padding: 2px var(--space-2);
		border-bottom: 1px solid var(--rule);
	}
	.rule-name {
		display: flex;
		justify-content: space-between;
		gap: var(--space-2);
		width: 100%;
		min-height: 36px;
		padding: 0 var(--space-1);
		border: 0;
		background: none;
		text-align: left;
		white-space: normal;
		font-size: var(--text-sm);
		line-height: 1.3;
		align-items: center;
	}
	.rule-name:hover:not(:disabled) {
		background: var(--rule);
	}
	.rule-name[aria-pressed='true'] {
		background: var(--insert-wash);
		box-shadow: inset 0 0 0 1px var(--ink);
		font-weight: 600;
	}
	.rule-name:disabled {
		color: var(--graphite);
		background: none;
	}
	.off .nm {
		color: var(--graphite);
	}
	.rule-error {
		grid-column: 2;
		display: flex;
		gap: var(--space-1);
		padding: 0 var(--space-1) var(--space-2);
	}
	.faint {
		color: var(--faint);
	}
	.tick {
		display: grid;
		place-items: center;
		width: 32px;
		height: 36px;
		margin-left: -8px;
		cursor: pointer;
	}
	.tab-count {
		margin-left: var(--space-1);
		color: var(--amber);
	}
	.why {
		display: block;
		margin-top: 2px;
		color: var(--amber);
		font-size: var(--text-xs);
		line-height: 1.25;
		white-space: normal;
	}
	.flags {
		margin: 0 0 var(--space-3);
		padding: var(--space-2) var(--space-3);
		background: var(--amber-wash);
		color: var(--amber);
		border-radius: var(--radius);
		list-style: none;
		font-size: var(--text-sm);
	}
	.head-actions {
		display: flex;
		gap: var(--space-2);
		align-items: center;
	}
	.skip {
		position: absolute;
		left: var(--space-3);
		top: var(--space-2);
		z-index: 10;
		padding: var(--space-2) var(--space-3);
		background: var(--ink);
		color: var(--paper);
		border-radius: var(--radius);
		transform: translateY(-200%);
	}
	.skip:focus {
		transform: none;
	}
	.rail-foot {
		padding: var(--space-4) var(--space-2) 0;
	}

	/* rows */
	.rows {
		display: grid;
		grid-template-rows: auto auto minmax(0, 1fr);
		border-right: 1px solid var(--rule);
	}
	.rows-bar {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
	}
	.count-shown {
		margin-left: auto;
		font-size: var(--text-sm);
	}
	.grid {
		display: grid;
		grid-template-columns: 5.5rem minmax(0, 1fr) minmax(0, 1fr) 4.5rem;
		column-gap: var(--space-3);
		padding: 0 var(--space-4);
	}
	.grid.head {
		padding-block: var(--space-2);
		border-top: 1px solid var(--rule);
		border-bottom: 1px solid var(--ink);
		font-size: var(--text-sm);
		font-weight: 600;
		color: var(--graphite);
	}
	.list {
		min-height: 0;
	}
	.cell {
		height: 100%;
		align-items: center;
	}
	.rn {
		display: grid;
		line-height: 1.2;
		font-weight: 600;
	}
	.rn small {
		font-weight: 400;
		font-size: var(--text-xs);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.snip {
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
		line-height: 1.35;
		font-size: var(--text-xs);
	}
	.snip :global(code) {
		font-size: var(--text-xs);
	}
	.changes {
		white-space: nowrap;
	}
	.changes :global(svg) {
		vertical-align: -2px;
	}
	.empty {
		padding: var(--space-6) var(--space-5);
		color: var(--graphite);
	}

	/* detail */
	.detail {
		overflow: auto;
		container-type: inline-size;
		padding: var(--space-4);
		display: grid;
		align-content: start;
		gap: var(--space-4);
	}
	.detail-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}
	.panes {
		display: grid;
		gap: var(--space-3);
	}
	@container (min-width: 40rem) {
		.panes {
			grid-template-columns: 1fr 1fr;
		}
	}
	.pane h3 {
		margin-bottom: var(--space-1);
	}
	pre {
		padding: var(--space-3);
		border: 1px solid var(--rule-strong);
		border-radius: var(--radius);
		background: var(--paper);
		max-height: 16rem;
		overflow: auto;
		line-height: 1.5;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.steps-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: var(--space-2);
	}
	.stepper {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--text-sm);
	}
	.steps ol {
		list-style: none;
		padding: 0;
		border-top: 1px solid var(--ink);
	}
	.stepbtn {
		display: grid;
		grid-template-columns: 1.5rem minmax(0, 1fr) auto;
		align-items: center;
		width: 100%;
		min-height: 38px;
		padding: 0 var(--space-2);
		border: 0;
		border-bottom: 1px solid var(--rule);
		border-radius: 0;
		text-align: left;
		background: none;
	}
	.stepbtn > span:first-child:not(.sn) {
		grid-column: 1 / -1;
	}
	.stepbtn[aria-pressed='true'] {
		background: var(--insert-wash);
		font-weight: 600;
	}
	.sn {
		color: var(--graphite);
		font-size: var(--text-sm);
	}
</style>
