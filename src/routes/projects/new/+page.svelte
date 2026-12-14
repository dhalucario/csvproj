<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { api } from '#lib/api';
	import { parseCsv, type ParsedCsv } from '#lib/csv';
	import Icon from '#lib/components/Icon.svelte';

	let text = $state('');
	let fileName = $state('');
	let parsed = $state<ParsedCsv | null>(null);
	let name = $state('');
	let picked = $state<string[]>([]);
	let error = $state('');
	let busy = $state(false);
	let dragging = $state(false);

	const HTML_LIKE = /<\/?[a-z][a-z0-9-]*(\s[^>]*)?\/?>|&nbsp;|&amp;/i;

	/** Share of non-empty sample cells that contain markup. */
	function htmlShare(c: number, rows: string[][]): number {
		const cells = rows
			.slice(0, 200)
			.map((r) => r[c] ?? '')
			.filter(Boolean);
		return cells.length ? cells.filter((v) => HTML_LIKE.test(v)).length / cells.length : 0;
	}

	async function load(file: File | undefined) {
		if (!file) return;
		error = '';
		try {
			const t = await file.text();
			const p = parseCsv(t);
			if (p.headers.length === 0) throw new Error('This file has no header row.');
			text = t;
			parsed = p;
			fileName = file.name;
			name = file.name.replace(/\.[^.]+$/, '');
			picked = p.headers.filter((_, c) => htmlShare(c, p.rows) >= 0.5);
		} catch (e) {
			parsed = null;
			error = e instanceof Error ? e.message : String(e);
		}
	}

	const problems = $derived.by(() => {
		if (!parsed) return [];
		const out: string[] = [];
		const h = parsed.headers;
		if (h.some((x) => !x.trim())) out.push('A column has no name. Add a header to every column.');
		if (new Set(h).size !== h.length) out.push('Column names must be unique.');
		return out;
	});
	const canCreate = $derived(
		!!parsed && !!name.trim() && picked.length > 0 && problems.length === 0 && !busy
	);

	async function create() {
		if (!parsed) return;
		busy = true;
		error = '';
		try {
			const project = await api().projects.create({
				name: name.trim(),
				csv: text,
				htmlColumns: picked,
				delimiter: parsed.delimiter
			});
			await goto(resolve('/projects/[id]', { id: project.id }));
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
			busy = false;
		}
	}

	const fmt = new Intl.NumberFormat('en');
	const sample = (c: number) =>
		parsed?.rows
			.find((r) => (r[c] ?? '').trim())
			?.[c]?.replace(/\s+/g, ' ')
			.slice(0, 90) ?? '';
</script>

<div class="page">
	<header>
		<div>
			<h1>Import CSV</h1>
			<p>Choose a file, then mark the columns that contain HTML. Everything else is left alone.</p>
		</div>
	</header>

	{#if error}
		<div class="banner" role="alert"><Icon name="alert" /> {error}</div>
	{/if}

	<div
		class="drop"
		class:over={dragging}
		role="presentation"
		ondragover={(e) => {
			e.preventDefault();
			dragging = true;
		}}
		ondragleave={() => (dragging = false)}
		ondrop={(e) => {
			e.preventDefault();
			dragging = false;
			void load(e.dataTransfer?.files[0]);
		}}
	>
		<Icon name="upload" size={20} />
		<div>
			<label class="file" class:secondary={!!parsed} for="csv-file">
				{fileName ? 'Choose a different file' : 'Choose a CSV file'}
			</label>
			<input
				id="csv-file"
				class="sr-only"
				type="file"
				accept=".csv,text/csv,text/plain"
				onchange={(e) => void load(e.currentTarget.files?.[0])}
			/>
			<p class="hint">
				{#if parsed}
					<strong>{fileName}</strong> · {fmt.format(parsed.rows.length)} rows · {parsed.headers
						.length} columns
				{:else}
					or drop it here. Delimiter and quoting are detected automatically.
				{/if}
			</p>
		</div>
	</div>

	{#if parsed}
		<form
			onsubmit={(e) => {
				e.preventDefault();
				void create();
			}}
		>
			<div class="field name">
				<label for="pname">Project name</label>
				<input id="pname" type="text" bind:value={name} />
			</div>

			<fieldset>
				<legend><h2>Which columns contain HTML?</h2></legend>
				<p class="hint">
					Columns that look like HTML are already ticked. Rules run only on ticked columns.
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
						{#each parsed.headers as h, c (c)}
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

			{#each problems as p (p)}
				<p class="error">{p}</p>
			{/each}
			{#if picked.length === 0}
				<p class="hint">Tick at least one column to continue.</p>
			{/if}

			<div class="actions">
				<button class="primary" type="submit" disabled={!canCreate}>
					{busy ? 'Creating…' : 'Create project'}
				</button>
				<a class="button" href={resolve('/')}>Cancel</a>
			</div>
		</form>
	{/if}
</div>

<style>
	.drop {
		display: flex;
		gap: var(--space-4);
		align-items: center;
		padding: var(--space-5);
		border: 1px dashed var(--rule-strong);
		border-radius: var(--radius);
		margin-bottom: var(--space-5);
		transition: background-color 150ms var(--ease);
	}
	.drop.over {
		background: var(--insert-wash);
		border-color: var(--ink);
	}
	.file {
		display: inline-block;
		padding: 6px var(--space-4);
		border: 1px solid var(--ink);
		border-radius: var(--radius);
		background: var(--ink);
		color: var(--paper);
		font-size: var(--text-md);
		font-weight: 400;
		cursor: pointer;
		margin-bottom: var(--space-2);
	}
	.file:hover {
		background: #000;
	}
	.file.secondary {
		background: var(--paper);
		color: var(--ink);
		border-color: var(--rule-strong);
	}
	.file.secondary:hover {
		background: var(--panel);
		border-color: var(--graphite);
	}
	.drop:has(input:focus-visible) .file {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
	}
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
</style>
