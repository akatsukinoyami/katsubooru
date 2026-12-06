<script lang="ts">
	import { t } from '#lib/t.ts';
	// "3 of 12 pages missing" and the button that asks the worker to fetch them.
	import Icon from '#lib/components/Icon.svelte';
	import { enhance } from '$app/forms';

	let { setId, missing, total, queued, canFetch }: { setId: number; missing: number; total: number; queued: boolean; canFetch: boolean } = $props();
</script>

{#if missing}
	<span class="text-yellow-500">{t('Missing pages: {n} of {total}', { n: missing, total })}</span>
	{#if queued}
		<span>{t('(queued, the worker fetches them soon)')}</span>
	{:else if canFetch}
		<form method="POST" action="/sets/{setId}?/fetch" use:enhance class="inline"><button class="btn btn-sm"><Icon name="download" />{t('Fetch missing pages')}</button></form>
	{/if}
{/if}
