<script lang="ts">
	import { t } from '#lib/t.ts';
	import TagInput from '#lib/components/TagInput.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { frameClass, frameTitle } from '#lib/frames.ts';

	let { data } = $props();
	let q = $derived(data.q);
	const pageUrl = (p: number) => `?${new URLSearchParams({ q: data.q, page: String(p) })}`;
</script>

<form class="mb-3 flex items-center gap-2">
	<TagInput bind:value={q} label={t('Search tags')} />
	<button class="btn"><Icon name="search" />{t('Search')}</button>
</form>

{#if data.media.length}
	<div class="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2">
		{#each data.media as m (m.id)}
			<a href="/media/{m.id}" title={frameTitle(m, t)} class="flex aspect-square items-center justify-center rounded-md border-2 bg-zinc-900 {frameClass(data.frame, m)}">
				<img src="/thumb/{m.id}" alt={t('Media {id}', { id: m.id })} loading="lazy" class="max-h-full max-w-full" />
			</a>
		{/each}
	</div>
{:else}
	<p class="text-zinc-400">{t('Nothing found.')}</p>
{/if}

<nav class="mt-3 flex items-center justify-center gap-2" aria-label={t('Pages')}>
	{#if data.page > 1}<a href={pageUrl(data.page - 1)} class="btn btn-ghost"><Icon name="prev" />{t('Previous')}</a>{/if}
	<span class="text-sm text-zinc-400">{t('Page {n}', { n: data.page })}</span>
	{#if data.hasNext}<a href={pageUrl(data.page + 1)} class="btn btn-ghost">{t('Next')}<Icon name="next" /></a>{/if}
</nav>
