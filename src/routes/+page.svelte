<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { api } from '#lib/api';
	import Icon from '#lib/components/Icon.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let confirming = $state<string | null>(null);
	let error = $state('');

	const fmt = new Intl.NumberFormat('en');
	const when = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

	async function remove(id: string) {
		try {
			await api().projects.remove(id);
			confirming = null;
			error = '';
			await invalidateAll();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		}
	}
</script>

<div class="page">
	<header>
		<div>
			<h1>Projects</h1>
			<p>Each project is an imported CSV. Rules are shared; each project turns them on or off.</p>
		</div>
		<a class="button primary" href={resolve('/projects/new')}><Icon name="upload" /> Import CSV</a>
	</header>

	{#if error}
		<div class="banner" role="alert"><Icon name="alert" /> {error}</div>
	{/if}

	{#if data.projects.length === 0}
		<section class="empty">
			<h2>No projects yet</h2>
			<p>
				Import a CSV and choose which columns hold HTML. The {data.ruleCount} rules in your library clean
				those columns, and the export keeps each original column with the cleaned version beside it.
			</p>
			<a class="button primary" href={resolve('/projects/new')}>
				<Icon name="upload" /> Import your first CSV
			</a>
		</section>
	{:else}
		<table class="list">
			<thead>
				<tr>
					<th scope="col">Name</th>
					<th scope="col" class="r">Rows</th>
					<th scope="col">HTML columns</th>
					<th scope="col" class="r">Rules off</th>
					<th scope="col">Updated</th>
					<th scope="col"><span class="sr-only">Actions</span></th>
				</tr>
			</thead>
			<tbody>
				{#each data.projects as p (p.id)}
					<tr>
						<th scope="row" class="name">
							<a href={resolve('/projects/[id]', { id: p.id })}>{p.name}</a>
						</th>
						<td class="r num">{fmt.format(p.csv.rowCount)}</td>
						<td class="mono cols">{p.htmlColumns.join(', ')}</td>
						<td class="r num">{p.disabledRuleIds.length || '—'}</td>
						<td class="muted">{when.format(new Date(p.updatedAt))}</td>
						<td class="r actions">
							{#if confirming === p.id}
								<button class="small danger" onclick={() => void remove(p.id)}>
									Delete project
								</button>
								<button class="small quiet" onclick={() => (confirming = null)}>Cancel</button>
							{:else}
								<a class="button small" href={resolve('/projects/[id]', { id: p.id })}>Open</a>
								<a
									class="button icon quiet"
									href={resolve('/projects/[id]/settings', { id: p.id })}
									aria-label="Settings for {p.name}"
									title="Project settings"
								>
									<Icon name="settings" />
								</a>
								<button
									class="icon quiet"
									aria-label="Delete {p.name}"
									onclick={() => (confirming = p.id)}
								>
									<Icon name="trash" />
								</button>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{/if}
</div>

<style>
	.name {
		font-weight: 600;
		text-align: left;
	}
	.name a {
		text-decoration: none;
	}
	.name a:hover {
		text-decoration: underline;
	}
	.cols {
		max-width: 18rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.actions {
		white-space: nowrap;
	}
	.empty {
		display: grid;
		gap: var(--space-3);
		justify-items: start;
		max-width: 36rem;
		padding: var(--space-6) 0;
		border-top: 1px solid var(--ink);
	}
	.empty p {
		color: var(--graphite);
	}
	.banner {
		margin-bottom: var(--space-4);
	}
</style>
