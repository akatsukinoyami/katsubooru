<script lang="ts">
	import { t } from '#lib/t.ts';
	import TagInput from '#lib/components/TagInput.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { frameClass, frameTitle } from '#lib/frames.ts';

	let { data } = $props();
	let q = $derived(data.q);
	const pageUrl = (p: number) => `?${new URLSearchParams({ q: data.q, page: String(p) })}`;
	// 9 page numbers: 1–9 on the first pages, then 4 before and 4 after the open one.
	const nums = $derived.by(() => {
		const from = Math.max(1, Math.min(data.page - 4, data.pages - 8));
		return Array.from({ length: Math.min(9, data.pages - from + 1) }, (_, i) => from + i);
	});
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

{#if data.pages > 1}
	<nav class="mt-3 flex flex-wrap items-center justify-center sm:gap-1" aria-label={t('Pages')}>
		{#if data.page > 1}
			<a href={pageUrl(1)} class="btn btn-ghost btn-sm" title={t('First page')} aria-label={t('First page')}><Icon name="first" /></a>
			<a href={pageUrl(data.page - 1)} class="btn btn-ghost btn-sm" title={t('Previous')} aria-label={t('Previous')}><Icon name="prev" /></a>
		{/if}
		{#each nums as n (n)}
			<a href={pageUrl(n)} class="btn btn-sm {n === data.page ? '' : 'btn-ghost'}" aria-current={n === data.page ? 'page' : undefined}>{n}</a>
		{/each}
		{#if data.page < data.pages}
			<a href={pageUrl(data.page + 1)} class="btn btn-ghost btn-sm" title={t('Next')} aria-label={t('Next')}><Icon name="next" /></a>
			{#if data.lastKnown}
				<a href={pageUrl(data.pages)} class="btn btn-ghost btn-sm" title={t('Last page ({n})', { n: data.pages })} aria-label={t('Last page ({n})', { n: data.pages })}><Icon name="last" /></a>
			{:else}
				<span class="btn btn-ghost btn-sm cursor-default opacity-30" role="link" aria-disabled="true" title={t('Last page: not counted, this search is too slow to count')} aria-label={t('Last page: not counted, this search is too slow to count')}><Icon name="last" /></span>
			{/if}
		{/if}
	</nav>
{/if}
