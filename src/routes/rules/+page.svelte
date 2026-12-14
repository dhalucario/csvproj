<script lang="ts">
	import { api } from '#lib/api';
	import type { Rule } from '#lib/engine/types';
	import Icon from '#lib/components/Icon.svelte';
	import RuleEditor from '#lib/components/RuleEditor.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	let rules = $state<Rule[]>(data.rules);
	// svelte-ignore state_referenced_locally
	let selected = $state<string | null>(data.rules[0]?.id ?? null);
	let dirty = $state(false);
	let error = $state('');
	let confirmReset = $state(false);

	const current = $derived(rules.find((r) => r.id === selected) ?? null);

	function select(id: string) {
		if (id === selected) return;
		if (dirty && !confirm('Discard your unsaved changes to this rule?')) return;
		dirty = false;
		selected = id;
	}

	async function move(i: number, d: -1 | 1) {
		const j = i + d;
		if (j < 0 || j >= rules.length) return;
		const next = rules.slice();
		[next[i], next[j]] = [next[j], next[i]];
		const before = rules;
		rules = next;
		try {
			await api().rules.reorder(next.map((r) => r.id));
			error = '';
		} catch (e) {
			rules = before;
			error = e instanceof Error ? e.message : String(e);
		}
	}

	async function reset() {
		try {
			rules = await api().rules.reset();
			selected = rules[0]?.id ?? null;
			dirty = false;
			confirmReset = false;
			error = '';
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		}
	}

	function saved(r: Rule) {
		const i = rules.findIndex((x) => x.id === r.id);
		if (i >= 0) rules[i] = r;
		else rules = [...rules, r];
		selected = r.id;
		dirty = false;
	}
	function deleted() {
		const i = rules.findIndex((r) => r.id === selected);
		rules = rules.filter((r) => r.id !== selected);
		selected = rules[Math.min(i, rules.length - 1)]?.id ?? null;
		dirty = false;
	}
</script>

<svelte:head><title>Rules · csvproj</title></svelte:head>

<div class="rules">
	<aside aria-label="Rule library">
		<div class="head">
			<div>
				<h1>Rules</h1>
				<p class="muted">Run top to bottom, in every project.</p>
			</div>
			<button class="small primary" onclick={() => select('new')}>
				<Icon name="plus" size={14} /> New
			</button>
		</div>
		{#if error}<div class="banner" role="alert"><Icon name="alert" /> {error}</div>{/if}
		<ol>
			{#each rules as r, i (r.id)}
				<li aria-current={selected === r.id ? 'true' : undefined}>
					<span class="pos num muted">{i + 1}</span>
					<button class="pick" onclick={() => select(r.id)}>
						<span class="nm">{r.name}</span>
						<span class="kind muted">
							{r.selectorType === 'css' ? 'CSS' : 'XPath'} · {r.action.type}
						</span>
					</button>
					<span class="move">
						<button
							class="icon quiet"
							aria-label="Move {r.name} up"
							disabled={i === 0}
							onclick={() => move(i, -1)}
						>
							<Icon name="up" size={14} />
						</button>
						<button
							class="icon quiet"
							aria-label="Move {r.name} down"
							disabled={i === rules.length - 1}
							onclick={() => move(i, 1)}
						>
							<Icon name="down" size={14} />
						</button>
					</span>
				</li>
			{/each}
		</ol>
		<div class="foot">
			{#if confirmReset}
				<p class="hint">Replace all rules, including your own, with the defaults?</p>
				<button class="small danger" onclick={() => void reset()}>Reset rules</button>
				<button class="small quiet" onclick={() => (confirmReset = false)}>Cancel</button>
			{:else}
				<button class="small quiet" onclick={() => (confirmReset = true)}>Reset to defaults</button>
			{/if}
		</div>
	</aside>

	<section class="edit" aria-label="Rule editor">
		{#if selected === 'new'}
			{#key 'new'}
				<RuleEditor
					rule={null}
					bind:dirty
					onsaved={saved}
					ondeleted={deleted}
					oncancel={() => ((dirty = false), (selected = rules[0]?.id ?? null))}
				/>
			{/key}
		{:else if current}
			{#key current.id}
				<RuleEditor
					rule={current}
					bind:dirty
					onsaved={saved}
					ondeleted={deleted}
					oncancel={() => {}}
				/>
			{/key}
		{:else}
			<div class="blank">
				<h2>No rules yet</h2>
				<p class="muted">Create a rule, or reset to the defaults.</p>
			</div>
		{/if}
	</section>
</div>

<style>
	.rules {
		display: grid;
		grid-template-columns: 24rem minmax(0, 1fr);
		height: 100%;
	}
	aside {
		overflow: auto;
		background: var(--panel);
		border-right: 1px solid var(--rule);
		padding: var(--space-5) var(--space-4);
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: var(--space-3);
		margin-bottom: var(--space-4);
	}
	.head p {
		font-size: var(--text-sm);
	}
	ol {
		list-style: none;
		padding: 0;
		border-top: 1px solid var(--ink);
	}
	li {
		display: grid;
		grid-template-columns: 1.75rem minmax(0, 1fr) auto;
		align-items: center;
		border-bottom: 1px solid var(--rule);
	}
	li[aria-current='true'] {
		background: var(--insert-wash);
		box-shadow: inset 0 0 0 1px var(--ink);
	}
	.pos {
		text-align: center;
		font-size: var(--text-xs);
	}
	.pick {
		display: grid;
		justify-items: start;
		gap: 0;
		min-height: 46px;
		padding: var(--space-1) var(--space-2);
		border: 0;
		border-radius: 0;
		background: none;
		text-align: left;
		white-space: normal;
		line-height: 1.25;
	}
	.pick:hover {
		background: var(--rule);
	}
	.kind {
		font-size: var(--text-xs);
	}
	.move {
		display: flex;
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		align-items: center;
		padding-top: var(--space-4);
	}
	.edit {
		overflow: auto;
		padding: var(--space-5) var(--space-6);
	}
	.blank {
		padding-top: var(--space-6);
	}
	.banner {
		margin-bottom: var(--space-3);
	}
</style>
