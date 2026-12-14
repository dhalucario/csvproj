<script lang="ts">
	import type { Seg } from '#lib/diff';

	/** Renders one side of a diff: deletions struck in pencil on `before`, insertions underlined on `after`. */
	let {
		segs,
		side,
		plain = false
	}: { segs: Seg[]; side: 'before' | 'after'; plain?: boolean } = $props();
	const mark = $derived(side === 'before' ? 'del' : 'ins');
</script>

<code class="diff">
	{#each segs as s, i (i)}{#if plain || s.kind === 'same'}{s.text}{:else}<span class={mark}>
				{s.text}
			</span>{/if}{/each}
</code>

<style>
	.diff {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
