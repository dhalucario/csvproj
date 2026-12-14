<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { api } from '#lib/api';
	import { parseCsv } from '#lib/csv';
	import Icon from '#lib/components/Icon.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const project = $derived(data.project);

	// Editable copies; the page is keyed on the project id by the router, so reading once is fine.
	// svelte-ignore state_referenced_locally
	let name = $state(data.project.name);
	// svelte-ignore state_referenced_locally
	let picked = $state<string[]>([...data.project.htmlColumns]);
	let busy = $state(false);
	let error = $state('');

	const parsed = $derived(parseCsv(data.source, data.project.csv.delimiter));
	const fmt = new Intl.NumberFormat('en');
	const sample = (c: number) =>
		parsed.rows
			.find((r) => (r[c] ?? '').trim())
			?.[c]?.replace(/\s+/g, ' ')
			.slice(0, 90) ?? '';

	const dirty = $derived(
		name.trim() !== project.name ||
			picked.length !== project.htmlColumns.length ||
			picked.some((c) => !project.htmlColumns.includes(c))
	);
	const canSave = $derived(!!name.trim() && picked.length > 0 && dirty && !busy);

	async function save() {
		busy = true;
		error = '';
		try {
			await api().projects.update(project.id, {
				name: name.trim(),
				// Keep the CSV's own column order.
				htmlColumns: project.csv.headers.filter((h) => picked.includes(h))
			});
			await goto(resolve('/projects/[id]', { id: project.id }));
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
			busy = false;
		}
	}
</script>

<div class="page">
	<header>
		<div>
			<nav class="crumbs" aria-label="Breadcrumb">
				<a href={resolve('/')}>Projects</a><Icon name="chevron-right" size={12} />
				<a href={resolve('/projects/[id]', { id: project.id })}>{project.name}</a>
			</nav>
			<h1>Project settings</h1>
			<p>
				{fmt.format(project.csv.rowCount)} rows · {project.csv.headers.length} columns. The imported file
				is never changed.
			</p>
		</div>
	</header>

	{#if error}
		<div class="banner" role="alert"><Icon name="alert" /> {error}</div>
	{/if}

	<form
		onsubmit={(e) => {
			e.preventDefault();
			void save();
		}}
	>
		<div class="field name">
			<label for="pname">Project name</label>
			<input id="pname" type="text" bind:value={name} />
		</div>

		<fieldset>
			<legend><h2>Which columns contain HTML?</h2></legend>
			<p class="hint">
				Rules run only on ticked columns. Changing this re-runs the cleaning when you open the
				project. Rule on/off choices are kept.
			</p>
			<table class="list">
				<thead>
					<tr>
						<th scope="col"><span class="sr-only">HTML</span></th>
						<th scope="col">Column</th>
						<th scope="col">First value</th>
					</tr>
				</thead>
				<tbody>
					{#each project.csv.headers as h, c (c)}
						<tr>
							<td class="check">
								<input
									type="checkbox"
									value={h}
									bind:group={picked}
									aria-label="{h} contains HTML"
								/>
							</td>
							<th scope="row" class="mono colname">{h || '(unnamed)'}</th>
							<td class="mono sample">{sample(c)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</fieldset>

		{#if picked.length === 0}
			<p class="hint">Tick at least one column to save.</p>
		{/if}

		<div class="actions">
			<button class="primary" type="submit" disabled={!canSave}>
				{busy ? 'Saving…' : 'Save settings'}
			</button>
			<a class="button" href={resolve('/projects/[id]', { id: project.id })}>Cancel</a>
		</div>
	</form>
</div>

<style>
	form {
		display: grid;
		gap: var(--space-5);
	}
	.name {
		max-width: 28rem;
	}
	fieldset {
		border: 0;
		padding: 0;
		min-width: 0;
		display: grid;
		gap: var(--space-2);
	}
	.check {
		width: 2.5rem;
		text-align: center;
	}
	.colname {
		text-align: left;
		font-size: var(--text-sm);
		font-weight: 600;
		white-space: nowrap;
	}
	.sample {
		color: var(--graphite);
		max-width: 28rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.actions {
		display: flex;
		gap: var(--space-3);
	}
	.crumbs {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		font-size: var(--text-sm);
		color: var(--graphite);
		margin-bottom: var(--space-2);
	}
	.crumbs a {
		color: inherit;
	}
</style>
