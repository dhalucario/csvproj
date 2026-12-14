<script lang="ts">
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const links = [
		{
			href: resolve('/'),
			label: 'Projects',
			match: (p: string) => p === '/' || p.startsWith('/projects')
		},
		{ href: resolve('/rules'), label: 'Rules', match: (p: string) => p.startsWith('/rules') }
	];
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>csvproj</title>
</svelte:head>

<div class="shell">
	<header class="bar">
		<a class="brand" href={resolve('/')}>csvproj</a>
		<nav aria-label="Main">
			{#each links as l (l.href)}
				<a href={l.href} aria-current={l.match(page.url.pathname) ? 'page' : undefined}>
					{l.label}
				</a>
			{/each}
		</nav>
	</header>
	<div class="content">
		{@render children()}
	</div>
</div>

<style>
	.shell {
		display: grid;
		grid-template-rows: var(--header-h) minmax(0, 1fr);
		height: 100dvh;
	}
	.bar {
		display: flex;
		align-items: stretch;
		gap: var(--space-6);
		padding: 0 var(--space-5);
		border-bottom: 2px solid var(--ink);
	}
	.brand {
		display: flex;
		align-items: center;
		font-weight: 700;
		font-size: var(--text-lg);
		letter-spacing: -0.01em;
		text-decoration: none;
	}
	nav {
		display: flex;
		gap: var(--space-5);
	}
	nav a {
		display: flex;
		align-items: center;
		color: var(--graphite);
		text-decoration: none;
		margin-bottom: -2px;
		border-bottom: 2px solid transparent;
	}
	nav a:hover {
		color: var(--ink);
	}
	nav a[aria-current='page'] {
		color: var(--ink);
		font-weight: 600;
		border-bottom-color: var(--pencil);
	}
	.content {
		min-height: 0;
		overflow: auto;
	}
</style>
