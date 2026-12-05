<script lang="ts">
	import { RATING_LABEL } from '#lib/rating.ts';
	import Icon from '#lib/components/Icon.svelte';
	import { linkParts } from '#lib/text.ts';
	import MissingPages from '#lib/components/MissingPages.svelte';
	import { goto } from '$app/navigation';
	import { enhance } from '$app/forms';

	let { data, form } = $props();
	let naming = $state(false);
	let suggesting = $state(false);
	const m = $derived(data.media);
	const isVideo = $derived(['mp4', 'webm'].includes(m.ext));
	let showNotes = $state(true);
	const pct = (v: number, of: number) => `${(v / of) * 100}%`;

	// Lists under the image. The first one is what arrow keys and the image sides step through.
	const lists = $derived([
		...data.sets.map((s) => ({ key: `set${s.id}`, title: '', set: s, ids: s.ids })),
		{ key: 'variants', title: 'Variants', set: null, ids: data.variants }
	].filter((l) => l.set || l.ids.length));
	const near = (ids: number[], d: number) => ids[ids.indexOf(m.id) + d];
	const prev = $derived(lists[0] && near(lists[0].ids, -1));
	const next = $derived(lists[0] && near(lists[0].ids, 1));

	function onkeydown(e: KeyboardEvent) {
		const t = e.target as HTMLElement;
		if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
		const to = e.key === 'ArrowLeft' ? prev : e.key === 'ArrowRight' ? next : undefined;
		if (to) { e.preventDefault(); goto(`/media/${to}`); }
	}

	// Height of everything under the image, so on a computer the image leaves room for it on the screen.
	let below = $state(0);
	// 4.5rem = sticky header + page padding.
	const maxH = $derived(`calc(100dvh - 4.5rem - ${below}px)`);
	let strips: HTMLElement | undefined = $state();
	// Keep the open media in view in long lists.
	$effect(() => {
		void m.id;
		// Only the row scrolls sideways; scrollIntoView would also scroll the page on a phone.
		for (const el of strips?.querySelectorAll<HTMLElement>('[aria-current="page"]') ?? []) {
			const row = el.parentElement!;
			row.scrollLeft = el.offsetLeft - row.offsetLeft - (row.clientWidth - el.clientWidth) / 2;
		}
	});
</script>

<svelte:window {onkeydown} />

<div class="flex flex-col-reverse gap-6 md:flex-row">
	<aside class="shrink-0 md:w-64">
		<div class="flex items-center justify-between">
			<h2>Tags</h2>
			{#if data.canSuggest && !form?.suggested}
				<form method="POST" action="?/suggest" use:enhance={() => { suggesting = true; return async ({ update }) => { await update({ reset: false }); suggesting = false; }; }}>
					<button class="btn btn-ghost btn-sm" disabled={suggesting} title="Ask the tagger model (nothing is saved)" aria-label="Suggest tags with the tagger model"><Icon name="autoTag" /></button>
				</form>
			{/if}
		</div>
		<ul class="mb-4 text-sm">
			{#each data.tags as t (t.name)}
				<li class={t.type} title={t.sources}><a href="/?q={encodeURIComponent(t.name)}" class:italic={!t.site}>{t.name}</a> <span class="text-xs text-zinc-500">{t.count}</span></li>
			{/each}
		</ul>
		{#if data.tags.some((t) => !t.site)}<p class="-mt-3 mb-4 text-xs text-zinc-500">Italic = only the model sees it. Hover a tag for its sources.</p>{/if}
		{#if form?.suggested}
			{@const have = new Set(data.tags.filter((t) => t.site).map((t) => t.name))}
			<h2>Model sees</h2>
			<p class="mb-1 text-xs text-zinc-400">Rating: {RATING_LABEL[form.suggested.rating]}. Grey = the sites have it too.</p>
			<ul class="mb-4 text-sm">
				{#each form.suggested.tags as t (t.name)}
					<li class={have.has(t.name) ? 'text-zinc-500' : t.type}>{t.name} <span class="text-xs text-zinc-500">{t.score.toFixed(2)}</span></li>
				{/each}
			</ul>
		{/if}
		{#if form?.tagError}<p role="alert" class="mb-4 text-sm text-red-400">{form.tagError}</p>{/if}
		<h2>Info</h2>
		<p class="mb-4 text-sm">{m.width}×{m.height}, {m.ext}, {(m.size / 1024 / 1024).toFixed(1)} MB<br />Rating: {RATING_LABEL[m.rating]}</p>
		<h2>Sources</h2>
		<ul class="text-sm">
			{#each data.sources as s (s.url)}
				<li class="flex min-w-0 items-center gap-1">
					{s.site}: <a href={s.url} target="_blank" rel="noreferrer" class="inline-flex min-w-0 items-center gap-1"><span class="truncate">{s.id}</span><Icon name="external" size={12} /></a>
				</li>
			{/each}
		</ul>
	</aside>
	<section class="min-w-0 flex-1">
		{#if isVideo}
			<!-- Edge to edge on narrow screens (tags are below then): undo the page padding. -->
			<!-- svelte-ignore a11y_media_has_caption -->
			<video src="/file/{m.id}" controls loop style:--max-h={maxH} class="-mx-4 -mt-3 max-h-[90vh] max-w-[calc(100%+2rem)] md:m-0 md:max-h-(--max-h) md:max-w-full"></video>
		{:else}
			<div class="relative -mx-4 -mt-3 inline-block md:m-0">
				<a href="/file/{m.id}"><img src="/file/{m.id}" alt="Media {m.id}" style:--max-h={maxH} class="block max-h-[90vh] max-w-full md:max-h-(--max-h)" /></a>
				<!-- Touch screens: a tap on either side of the image goes forward. Back is the buttons only. -->
				{#if next}
					<a href="/media/{next}" class="absolute inset-y-0 left-0 hidden w-1/4 pointer-coarse:block" aria-label="Next"></a>
					<a href="/media/{next}" class="absolute inset-y-0 right-0 hidden w-1/4 pointer-coarse:block" aria-label="Next"></a>
				{/if}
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
		{/if}
		<div bind:clientHeight={below} bind:this={strips}>
		{#if !isVideo && data.notes.length}
				<p class="mt-1 text-sm">
					<button class="btn btn-ghost btn-sm" onclick={() => (showNotes = !showNotes)} aria-pressed={showNotes}>
						{showNotes ? 'Hide' : 'Show'} translation notes ({data.notes.length})
					</button>
				</p>
		{/if}
		{#each lists as l (l.key)}
			{@const p = near(l.ids, -1)}
			{@const n = near(l.ids, 1)}
			<section class="mt-3">
				<div class="mb-1 flex flex-wrap items-center gap-2 text-sm text-zinc-400">
					<a href={p ? `/media/${p}` : undefined} class="btn btn-ghost btn-sm" class:opacity-30={!p} aria-disabled={!p} title="Previous" aria-label="Previous"><Icon name="prev" /></a>
					<a href={n ? `/media/${n}` : undefined} class="btn btn-ghost btn-sm" class:opacity-30={!n} aria-disabled={!n} title="Next" aria-label="Next"><Icon name="next" /></a>
					{#if l.set}
						<a href="/sets/{l.set.id}">{l.set.title}</a> · page {l.set.page} of {l.set.total}
						<MissingPages setId={l.set.id} missing={l.set.missing} total={l.set.total} queued={l.set.queued} canFetch={data.canFetch} />
					{:else}
						<h2 class="m-0">{l.title}</h2>
						{#if l.key === 'variants' && data.canFetch}
							{#if naming}
								<form method="POST" action="?/makeSet" class="flex items-center gap-1">
									<!-- svelte-ignore a11y_autofocus -->
									<input class="input input-sm" name="title" required autofocus placeholder="Set title" aria-label="Set title" />
									<button class="btn btn-sm" title="Make a set of these pictures" aria-label="Make a set of these pictures"><Icon name="sets" /></button>
									<button type="button" class="btn btn-ghost btn-sm" onclick={() => (naming = false)} title="Cancel" aria-label="Cancel"><Icon name="close" /></button>
								</form>
							{:else}
								<button type="button" class="btn btn-ghost btn-sm" onclick={() => (naming = true)} title="These are pages of one comic: make a set" aria-label="Make a set"><Icon name="sets" /></button>
							{/if}
						{/if}
						{#if form?.error}<span role="alert" class="text-red-400">{form.error}</span>{/if}
					{/if}
				</div>
				<!-- One row that scrolls sideways: its height never changes, so the image size stays the same. -->
				<div class="flex gap-2 overflow-x-auto pb-1">
					{#each l.ids as id (id)}
						<a href="/media/{id}" aria-current={id === m.id ? 'page' : undefined} class="flex size-20 shrink-0 items-center justify-center rounded-md bg-zinc-900 {id === m.id ? 'ring-2 ring-sky-400' : ''}"><img src="/thumb/{id}" alt="Media {id}" loading="lazy" class="max-h-full max-w-full" /></a>
					{/each}
				</div>
			</section>
		{/each}
		</div>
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
