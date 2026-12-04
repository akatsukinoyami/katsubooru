<script lang="ts">
	let { data } = $props();
</script>

<svelte:head><title>Sets · KatsuBooru</title></svelte:head>

{#if data.sets.length}
	<div class="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3">
		{#each data.sets as s (s.id)}
			<a href="/sets/{s.id}" class="no-underline">
				<div class="flex aspect-square items-center justify-center rounded-md bg-zinc-900">
					<img src="/thumb/{s.cover}" alt="" loading="lazy" class="max-h-full max-w-full" />
				</div>
				<p class="mt-1 line-clamp-2 text-sm text-zinc-200">{s.title}</p>
				<p class="text-xs text-zinc-500">{s.pages} pages{#if s.missing}, <span class="text-yellow-500">{s.missing} missing</span>{/if}</p>
			</a>
		{/each}
	</div>
{:else}
	<p class="text-zinc-400">No sets yet. Pools from the sites show up here after the worker reads them.</p>
{/if}
