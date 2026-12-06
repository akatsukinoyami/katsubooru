<script lang="ts">
	import { t } from '#lib/t.ts';
	import Icon from '#lib/components/Icon.svelte';
	import MissingPages from '#lib/components/MissingPages.svelte';

	let { data } = $props();
</script>

<h1>{data.set.title}</h1>
<div class="mb-3 flex flex-wrap items-center gap-2 text-sm text-zinc-400">
	{t('Pages: {n}', { n: data.items.length })}
	{#each data.pools as p, i (i)}
		· {#if p.url}<a href={p.url} target="_blank" rel="noreferrer" title={p.title} class="inline-flex items-center gap-1">{p.site}<Icon name="external" size={12} /></a>{:else}<span title={p.title}>{p.site}</span>{/if}
	{/each}
	<MissingPages setId={data.set.id} missing={data.items.filter((i) => i.state === 'missing').length} total={data.items.length} queued={data.set.fetchMissing} canFetch={data.canFetch} />
	{#if data.canFetch && data.pools.some((p) => p.handMade)}
		<form method="POST" action="?/unmake">
			<button class="btn btn-ghost btn-sm" title={t('Not a set: make these pictures variants again')} aria-label={t('Undo set')}><Icon name="delete" /></button>
		</form>
	{/if}
</div>

<ol class="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2">
	{#each data.items as it, i (i)}
		<li>
			{#if it.mediaId}
				<a href="/media/{it.mediaId}" class="flex aspect-square items-center justify-center rounded-md bg-zinc-900">
					<img src="/thumb/{it.mediaId}" alt={t('Page {n}', { n: i + 1 })} loading="lazy" class="max-h-full max-w-full" />
				</a>
			{:else}
				<div class="flex aspect-square items-center justify-center rounded-md border border-dashed border-zinc-700 text-sm text-zinc-500">
					{it.state === 'missing' ? t('Missing') : t('Hidden')}
				</div>
			{/if}
			<p class="text-center text-xs text-zinc-500">{i + 1}</p>
		</li>
	{/each}
</ol>
