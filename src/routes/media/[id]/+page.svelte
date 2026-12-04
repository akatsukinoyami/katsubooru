<script lang="ts">
	import { RATING_LABEL } from '#lib/rating.ts';
	import Icon from '#lib/components/Icon.svelte';
	import { linkParts } from '#lib/text.ts';
	import MissingPages from '#lib/components/MissingPages.svelte';

	let { data } = $props();
	const m = $derived(data.media);
	const isVideo = $derived(['mp4', 'webm'].includes(m.ext));
	let showNotes = $state(true);
	const pct = (v: number, of: number) => `${(v / of) * 100}%`;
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
					<a href={p.url} target="_blank" rel="noreferrer" class="inline-flex items-center gap-1">{p.site}<Icon name="external" size={12} /></a>
					{#if p.artistUrl}· <a href={p.artistUrl} target="_blank" rel="noreferrer" class="inline-flex items-center gap-1">{URL.parse(p.artistUrl)?.hostname.replace(/^www\./, '') ?? 'original'}<Icon name="external" size={12} /></a>{/if}
				</li>
			{/each}
		</ul>
	</aside>
	<section class="min-w-0 flex-1">
		{#each data.sets as s (s.id)}
			<nav class="mb-2 flex flex-wrap items-center gap-2 text-sm text-zinc-400" aria-label="Set {s.title}">
				{#if s.prev}<a href="/media/{s.prev}" class="btn btn-ghost btn-sm" aria-label="Previous page"><Icon name="prev" /></a>{/if}
				<a href="/sets/{s.id}">{s.title}</a> · page {s.page} of {s.total}
				{#if s.next}<a href="/media/{s.next}" class="btn btn-ghost btn-sm" aria-label="Next page"><Icon name="next" /></a>{/if}
				<MissingPages setId={s.id} missing={s.missing} total={s.total} queued={s.queued} canFetch={data.canFetch} />
			</nav>
		{/each}
		{#if isVideo}
			<!-- Edge to edge on narrow screens (tags are below then): undo the page padding. -->
			<!-- svelte-ignore a11y_media_has_caption -->
			<video src="/file/{m.id}" controls loop class="-mx-4 -mt-3 max-h-[90vh] max-w-[calc(100%+2rem)] md:m-0 md:max-w-full"></video>
		{:else}
			<div class="relative -mx-4 -mt-3 inline-block md:m-0">
				<a href="/file/{m.id}"><img src="/file/{m.id}" alt="Media {m.id}" class="block max-h-[90vh] max-w-full" /></a>
				{#if showNotes}
					{#each data.notes as n, i (i)}
						<!-- Box in % of the image, so it follows the shown size. Text shows on hover or focus. -->
						<button
							type="button"
							class="group absolute cursor-default p-0 text-left border border-yellow-300/70 bg-yellow-100/20 outline-none focus:z-10 hover:z-10"
							style:left={pct(n.x, m.width)} style:top={pct(n.y, m.height)}
							style:width={pct(n.width, m.width)} style:height={pct(n.height, m.height)}
						>
							<!-- Open towards the image centre, so the text stays on the page. -->
							<span class="pointer-events-none absolute hidden {n.x + n.width / 2 > m.width / 2 ? 'right-0' : 'left-0'} {n.y + n.height / 2 > m.height / 2 ? 'bottom-full mb-1' : 'top-full mt-1'} w-max max-w-xs whitespace-pre-line rounded-md border border-zinc-700 bg-zinc-900 p-2 text-sm text-zinc-100 group-hover:block group-focus:block">{n.body}</span>
						</button>
					{/each}
				{/if}
			</div>
			{#if data.notes.length}
				<p class="mt-1 text-sm">
					<button class="btn btn-ghost btn-sm" onclick={() => (showNotes = !showNotes)} aria-pressed={showNotes}>
						{showNotes ? 'Hide' : 'Show'} translation notes ({data.notes.length})
					</button>
				</p>
			{/if}
		{/if}
		{#each [{ title: 'Variants', ids: data.variants }, { title: 'Related', ids: data.related }] as group (group.title)}
			{#if group.ids.length}
				<section class="mt-4">
					<h2>{group.title}</h2>
					<div class="flex flex-wrap gap-2">
						{#each group.ids as id (id)}
							<a href="/media/{id}" class="flex size-28 items-center justify-center rounded-md bg-zinc-900"><img src="/thumb/{id}" alt="Media {id}" loading="lazy" class="max-h-full max-w-full" /></a>
						{/each}
					</div>
				</section>
			{/if}
		{/each}
		{#each data.commentary as c, i (i)}
			<section class="card mt-4 max-w-3xl">
				<h2>Artist's commentary</h2>
				{#if c.title}<h3 class="font-semibold">{c.title}</h3>{/if}
				{#if c.body}<p class="whitespace-pre-line text-sm">{#each linkParts(c.body) as part, j (j)}{#if part.href}<a href={part.href} target="_blank" rel="noreferrer">{part.text}</a>{:else}{part.text}{/if}{/each}</p>{/if}
				{#if c.titleEn || c.bodyEn}
					<h3 class="mt-3 text-sm text-zinc-400">Translation</h3>
					{#if c.titleEn}<p class="font-semibold">{c.titleEn}</p>{/if}
					{#if c.bodyEn}<p class="whitespace-pre-line text-sm">{#each linkParts(c.bodyEn) as part, j (j)}{#if part.href}<a href={part.href} target="_blank" rel="noreferrer">{part.text}</a>{:else}{part.text}{/if}{/each}</p>{/if}
				{/if}
			</section>
		{/each}
	</section>
</div>
