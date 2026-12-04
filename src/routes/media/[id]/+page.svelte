<script lang="ts">
	import { RATING_LABEL } from '#lib/rating.ts';

	let { data } = $props();
	const m = $derived(data.media);
	const isVideo = $derived(['mp4', 'webm'].includes(m.ext));
</script>

<div class="layout">
	<aside>
		<h2>Tags</h2>
		<ul>
			{#each data.tags as t (t.name)}
				<li class={t.type}><a href="/?q={encodeURIComponent(t.name)}">{t.name}</a> <span class="count">{t.count}</span></li>
			{/each}
		</ul>
		<h2>Info</h2>
		<p>{m.width}×{m.height}, {m.ext}, {(m.size / 1024 / 1024).toFixed(1)} MB<br />Rating: {RATING_LABEL[m.rating]}</p>
		<h2>Sources</h2>
		<ul>
			{#each data.posts as p (p.url)}
				<li><a href={p.url} rel="noreferrer">{p.site}</a>{#if p.artistUrl} · <a href={p.artistUrl} rel="noreferrer">original</a>{/if}</li>
			{/each}
		</ul>
	</aside>
	<section>
		{#if isVideo}
			<!-- svelte-ignore a11y_media_has_caption -->
			<video src="/file/{m.id}" controls loop></video>
		{:else}
			<a href="/file/{m.id}"><img src="/file/{m.id}" alt="Media {m.id}" /></a>
		{/if}
	</section>
</div>

<style>
	.layout { display: flex; gap: 1.5rem; }
	aside { width: 260px; flex-shrink: 0; }
	aside ul { list-style: none; padding: 0; margin: 0 0 1rem; }
	h2 { font-size: 1rem; margin: 0 0 0.4rem; }
	.count { opacity: 0.6; font-size: 0.85em; }
	section { flex: 1; min-width: 0; }
	img, video { max-width: 100%; max-height: 90vh; }
	@media (max-width: 700px) { .layout { flex-direction: column-reverse; } aside { width: auto; } }
</style>
