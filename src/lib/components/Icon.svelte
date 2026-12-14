<script lang="ts">
	/** One stroke weight (1.5), one 16px grid. */
	type Name =
		| 'up'
		| 'down'
		| 'plus'
		| 'trash'
		| 'download'
		| 'upload'
		| 'check'
		| 'x'
		| 'alert'
		| 'chevron-right'
		| 'prev'
		| 'next'
		| 'deleatur'
		| 'settings';
	let { name, size = 16 }: { name: Name; size?: number } = $props();

	const paths: Record<Name, string> = {
		up: 'M8 13V3M3.5 7.5 8 3l4.5 4.5',
		down: 'M8 3v10M3.5 8.5 8 13l4.5-4.5',
		plus: 'M8 3v10M3 8h10',
		trash: 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5M7 7v4M9 7v4',
		download: 'M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13h10',
		upload: 'M8 10.5v-8M4.5 6 8 2.5 11.5 6M3 13h10',
		check: 'M3 8.5 6.5 12 13 4.5',
		x: 'M4 4l8 8M12 4l-8 8',
		alert: 'M8 2.5 14 13H2L8 2.5ZM8 6.5v3M8 11.2v.1',
		'chevron-right': 'M6 3.5 10.5 8 6 12.5',
		prev: 'M10 3.5 5.5 8l4.5 4.5',
		next: 'M6 3.5 10.5 8 6 12.5',
		// Three sliders: reads as "settings" more clearly than a gear at 16px.
		settings: 'M2.5 4h6M11.5 4h2M10 2.5v3M2.5 8h2M7.5 8h6M6 6.5v3M2.5 12h7M12.5 12h1M11 10.5v3',
		// Proofreader's deleatur: the looped delete mark.
		deleatur:
			'M4 5.5c0-2 2.5-3 4.5-2.5 2.2.6 2.8 3 .8 4.2L3.5 11.5c-1 .6-.3 2 1 1.7 2-.5 5-2.6 7.5-7'
	};
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 16 16"
	fill="none"
	stroke="currentColor"
	stroke-width="1.5"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
	focusable="false"
>
	<path d={paths[name]} />
</svg>
