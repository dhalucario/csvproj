<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		count,
		rowHeight,
		selected = $bindable(0),
		row,
		label,
		empty,
		resetKey = ''
	}: {
		count: number;
		rowHeight: number;
		/** Position of the selected row in the list (not the data index). */
		selected?: number;
		row: Snippet<[number]>;
		label: string;
		empty?: Snippet;
		/** When this changes, the list scrolls back to the top. */
		resetKey?: string;
	} = $props();

	const OVERSCAN = 6;
	let viewport: HTMLDivElement | undefined = $state();
	let scrollTop = $state(0);
	let height = $state(0);

	const first = $derived(Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN));
	const last = $derived(Math.min(count, Math.ceil((scrollTop + height) / rowHeight) + OVERSCAN));
	const visible = $derived(Array.from({ length: Math.max(0, last - first) }, (_, k) => first + k));

	$effect(() => {
		void resetKey;
		if (viewport) viewport.scrollTop = 0;
	});

	export function scrollToIndex(i: number) {
		if (!viewport) return;
		const top = i * rowHeight;
		if (top < viewport.scrollTop) viewport.scrollTop = top;
		else if (top + rowHeight > viewport.scrollTop + viewport.clientHeight) {
			viewport.scrollTop = top + rowHeight - viewport.clientHeight;
		}
	}

	function move(to: number) {
		if (count === 0) return;
		selected = Math.min(count - 1, Math.max(0, to));
		scrollToIndex(selected);
	}

	function onkeydown(e: KeyboardEvent) {
		const page = Math.max(1, Math.floor(height / rowHeight) - 1);
		const keys: Record<string, number> = {
			ArrowDown: selected + 1,
			ArrowUp: selected - 1,
			PageDown: selected + page,
			PageUp: selected - page,
			Home: 0,
			End: count - 1
		};
		if (e.key in keys) {
			e.preventDefault();
			move(keys[e.key]);
		}
	}
</script>

<div
	class="viewport"
	role="listbox"
	tabindex="0"
	aria-label={label}
	aria-activedescendant={count ? `vrow-${selected}` : undefined}
	bind:this={viewport}
	bind:clientHeight={height}
	onscroll={(e) => (scrollTop = e.currentTarget.scrollTop)}
	{onkeydown}
>
	{#if count === 0}
		{@render empty?.()}
	{:else}
		<div class="space" style:height="{count * rowHeight}px">
			{#each visible as i (i)}
				<div
					class="item"
					id="vrow-{i}"
					role="option"
					tabindex="-1"
					aria-selected={i === selected}
					style:height="{rowHeight}px"
					style:transform="translateY({i * rowHeight}px)"
					onclick={() => (selected = i)}
					onkeydown={null}
				>
					{@render row(i)}
				</div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.viewport {
		overflow: auto;
		min-height: 0;
		height: 100%;
		position: relative;
	}
	.viewport:focus-visible {
		outline-offset: -2px;
	}
	.space {
		position: relative;
	}
	.item {
		position: absolute;
		inset-inline: 0;
		top: 0;
		border-bottom: 1px solid var(--rule);
		cursor: pointer;
		overflow: hidden;
	}
	.item:hover {
		background: var(--panel);
	}
	.item[aria-selected='true'] {
		background: var(--insert-wash);
		box-shadow: inset 0 0 0 1px var(--ink);
	}
</style>
