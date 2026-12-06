<script lang="ts">
	import { t } from '#lib/t.ts';
	import TagInput from '#lib/components/TagInput.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { frameClass, frameTitle } from '#lib/frames.ts';
	import { THUMB, THUMB_COOKIE } from '#lib/thumbSize.ts';

	let { data } = $props();
	let q = $derived(data.q);
	let thumb = $derived(data.thumb);
	const saveThumb = () => (document.cookie = `${THUMB_COOKIE}=${thumb}; path=/; max-age=31536000; samesite=lax`);
	// Sidebar links: the tag alone, or the open search with the tag added or excluded.
	const withTag = (tag: string) => `/?q=${encodeURIComponent(`${data.q} ${tag}`.trim())}`;
	const pageUrl = (p: number) => `?${new URLSearchParams({ q: data.q, page: String(p), ...(data.seed ? { seed: String(data.seed) } : {}) })}`;
	// 9 page numbers: 1–9 on the first pages, then 4 before and 4 after the open one.
	const nums = $derived.by(() => {
		const from = Math.max(1, Math.min(data.page - 4, data.pages - 8));
		return Array.from({ length: Math.min(9, data.pages - from + 1) }, (_, i) => from + i);
	});
</script>

<form class="mb-3 flex items-center gap-2">
	<TagInput bind:value={q} label={t('Search tags')} />
	<button class="btn"><Icon name="search" />{t('Search')}</button>
	<input type="range" class="hidden w-28 sm:block" min={THUMB.min} max={THUMB.max} step={THUMB.step} bind:value={thumb} onchange={saveThumb}
		title={t('Thumbnail size')} aria-label={t('Thumbnail size')} />
</form>

<div class="flex gap-4">
{#if data.tags.length}
	<aside class="hidden w-56 shrink-0 lg:block">
		<h2>{t('Tags')}</h2>
		<ul class="text-sm">
			{#each data.tags as tag (tag.name)}
				<li class="{tag.type} flex gap-1">
					<a href={withTag(tag.name)} class="text-zinc-500 hover:text-zinc-100" title={t('Add {tag} to the search', { tag: tag.name })} aria-label={t('Add {tag} to the search', { tag: tag.name })}>+</a>
					<a href={withTag(`-${tag.name}`)} class="text-zinc-500 hover:text-zinc-100" title={t('Exclude {tag} from the search', { tag: tag.name })} aria-label={t('Exclude {tag} from the search', { tag: tag.name })}>–</a>
					<a href="/?q={encodeURIComponent(tag.name)}" class="truncate">{tag.name}</a>
					<span class="text-xs text-zinc-500">{tag.count}</span>
				</li>
			{/each}
		</ul>
	</aside>
{/if}
<div class="min-w-0 flex-1">
{#if data.media.length}
	<div class="grid gap-2" style="grid-template-columns: repeat(auto-fill, minmax({thumb}px, 1fr))">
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
</div>
</div>
