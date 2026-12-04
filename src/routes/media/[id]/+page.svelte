<script lang="ts">
	import { RATING_LABEL } from '#lib/rating.ts';
	import Icon from '#lib/components/Icon.svelte';

	let { data } = $props();
	const m = $derived(data.media);
	const isVideo = $derived(['mp4', 'webm'].includes(m.ext));
</script>

<div class="flex flex-col-reverse gap-6 md:flex-row">
	<aside class="shrink-0 md:w-64">
		<h2>Tags</h2>
		<ul class="mb-4 text-sm">
			{#each data.tags as t (t.name)}
				<li class={t.type}><a href="/?q={encodeURIComponent(t.name)}">{t.name}</a> <span class="text-xs text-zinc-500">{t.count}</span></li>
			{/each}
		</ul>
		<h2>Info</h2>
		<p class="mb-4 text-sm">{m.width}×{m.height}, {m.ext}, {(m.size / 1024 / 1024).toFixed(1)} MB<br />Rating: {RATING_LABEL[m.rating]}</p>
		<h2>Sources</h2>
		<ul class="text-sm">
			{#each data.posts as p (p.url)}
				<li class="flex items-center gap-1">
					<a href={p.url} rel="noreferrer" class="inline-flex items-center gap-1">{p.site}<Icon name="external" size={12} /></a>
					{#if p.artistUrl}· <a href={p.artistUrl} rel="noreferrer" class="inline-flex items-center gap-1">original<Icon name="external" size={12} /></a>{/if}
				</li>
			{/each}
		</ul>
	</aside>
	<section class="min-w-0 flex-1">
		{#if isVideo}
			<!-- svelte-ignore a11y_media_has_caption -->
			<video src="/file/{m.id}" controls loop class="max-h-[90vh] max-w-full"></video>
		{:else}
			<a href="/file/{m.id}"><img src="/file/{m.id}" alt="Media {m.id}" class="max-h-[90vh] max-w-full" /></a>
		{/if}
	</section>
</div>
