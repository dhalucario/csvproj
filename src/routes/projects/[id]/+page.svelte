<script lang="ts">
	import ProjectView from '#lib/components/ProjectView.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{data.project.name} · csvproj</title></svelte:head>

{#key data.project.id}
	<ProjectView project={data.project} rules={data.rules} source={data.source} />
{/key}
