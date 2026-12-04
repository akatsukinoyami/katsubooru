<script lang="ts">
	import TagInput from '#lib/components/TagInput.svelte';

	let { data } = $props();
	let q = $derived(data.q);
	const pageUrl = (p: number) => `?${new URLSearchParams({ q: data.q, page: String(p) })}`;
</script>

<form class="search">
	<TagInput bind:value={q} />
	<button>Search</button>
</form>

{#if data.media.length}
	<div class="grid">
		{#each data.media as m (m.id)}
			<a href="/media/{m.id}" class="r-{m.rating}">
				<img src="/thumb/{m.id}" alt="Media {m.id}" loading="lazy" />
			</a>
		{/each}
	</div>
{:else}
	<p>Nothing found.</p>
{/if}

<nav class="pages" aria-label="Pages">
	{#if data.page > 1}<a href={pageUrl(data.page - 1)}>← Previous</a>{/if}
	<span>Page {data.page}</span>
	{#if data.hasNext}<a href={pageUrl(data.page + 1)}>Next →</a>{/if}
</nav>

<style>
	.search { display: flex; gap: 0.5rem; margin-bottom: 1rem; }
	.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 0.5rem; }
	.grid a { display: flex; align-items: center; justify-content: center; aspect-ratio: 1; background: var(--bg2); border: 2px solid transparent; }
	.grid a.r-q { border-color: #c0a030; }
	.grid a.r-e { border-color: #c04040; }
	img { max-width: 100%; max-height: 100%; }
	.pages { display: flex; gap: 1rem; justify-content: center; margin-top: 1rem; }
</style>
