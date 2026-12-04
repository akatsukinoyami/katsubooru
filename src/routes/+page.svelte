<script lang="ts">
	import TagInput from '#lib/components/TagInput.svelte';
	import Icon from '#lib/components/Icon.svelte';

	let { data } = $props();
	let q = $derived(data.q);
	const pageUrl = (p: number) => `?${new URLSearchParams({ q: data.q, page: String(p) })}`;
	// Border colour shows the rating at a glance: none = general/sensitive.
	const ring = { g: 'border-transparent', s: 'border-transparent', q: 'border-yellow-600', e: 'border-red-600' };
</script>

<form class="mb-3 flex items-center gap-2">
	<TagInput bind:value={q} />
	<button class="btn"><Icon name="search" />Search</button>
</form>

{#if data.media.length}
	<div class="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2">
		{#each data.media as m (m.id)}
			<a href="/media/{m.id}" class="flex aspect-square items-center justify-center rounded-md border-2 bg-zinc-900 {ring[m.rating]}">
				<img src="/thumb/{m.id}" alt="Media {m.id}" loading="lazy" class="max-h-full max-w-full" />
			</a>
		{/each}
	</div>
{:else}
	<p class="text-zinc-400">Nothing found.</p>
{/if}

<nav class="mt-3 flex items-center justify-center gap-2" aria-label="Pages">
	{#if data.page > 1}<a href={pageUrl(data.page - 1)} class="btn btn-ghost"><Icon name="prev" />Previous</a>{/if}
	<span class="text-sm text-zinc-400">Page {data.page}</span>
	{#if data.hasNext}<a href={pageUrl(data.page + 1)} class="btn btn-ghost">Next<Icon name="next" /></a>{/if}
</nav>
