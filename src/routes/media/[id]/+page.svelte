<script lang="ts">
	import { t } from '#lib/t.ts';
	import { RATING_LABEL } from '#lib/rating.ts';
	import { msg } from '#lib/i18n.ts';
	import Icon from '#lib/components/Icon.svelte';
	import { linkParts, withoutCovered } from '#lib/text.ts';
	import { noteTint } from '#lib/noteTint.ts';
	import MissingPages from '#lib/components/MissingPages.svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { enhance } from '$app/forms';
	import { burnNotes, shareFile } from '#lib/burnNotes.ts';

	let { data, form } = $props();
	let naming = $state(false);
	// Background job of this picture (translate, retag): from the page data, then from SSE while it runs (jobs.ts).
	let job = $derived(data.job);
	$effect(() => {
		if (job?.state !== 'running') return;
		const es = new EventSource(`/media/${m.id}/events`);
		es.onmessage = (e) => {
			const j = JSON.parse(e.data);
			if (j?.state === 'running') return;
			es.close();
			job = j;
			if (j?.state === 'done') { showNotes = true; invalidateAll(); }
		};
		return () => es.close();
	});
	// Share: the file as it is, or a copy with the notes as shown (translation or original) drawn in.
	let sharing = $state(false);
	async function share(burn: boolean) {
		sharing = true;
		try {
			if (burn && img) await shareFile(await burnNotes(img, shownNotes), `${m.id}-notes.jpg`);
			else await shareFile(await (await fetch(`/file/${m.id}`)).blob(), `${m.id}.${m.ext}`);
		} finally {
			sharing = false;
		}
	}
	const suggesting = $derived(job?.state === 'running' && job.kind === 'retag');
	const translating = $derived(job?.state === 'running' && job.kind !== 'retag');
	const m = $derived(data.media);
	const isVideo = $derived(['mp4', 'webm'].includes(m.ext));
	const noteTools = $derived(!isVideo && (data.notes.length > 0 || data.canTranslate));
	let showNotes = $state(true);
	// Our translation over the picture, or the text as it was (site note or OCR) to check it.
	let showOriginal = $state(false);
	// The notes of the viewer's language only (no English next to Russian); none yet: the originals.
	const layer = $derived(data.notes.filter((n) => n.inLang));
	const shownNotes = $derived(withoutCovered(showOriginal || !layer.length ? data.notes : layer).map((n) => ({ ...n, body: showOriginal || !n.translation ? n.body : n.translation, lang: showOriginal || !n.translation ? (n.ocr ? 'ja' : 'en') : data.lang })));
	// Auto-translate while reading a set: a page with no translation yet sends its translate form once.
	// shortcut: a page with no text is read again on each visit (OCR only, DeepSeek is not called); a "no text" mark would stop that.
	let autoForm = $state<HTMLFormElement>();
	let tried = 0;
	$effect(() => {
		if (!data.autoTranslate || !data.sets.length || !autoForm || translating || tried === m.id) return;
		if (data.notes.some((n) => n.translated || n.ocr)) return;
		tried = m.id;
		autoForm.requestSubmit();
	});
	const pct = (v: number, of: number) => `${(v / of) * 100}%`;
	// Notes over the picture: the biggest font (12–16 px) at which the text fits the note's height.
	// Still too long at 12 px: the box grows down (min-height) and the text wraps, smaller text is hard to read. Again when the picture resizes.
	// Then the bubble colour under it; an ellipse when the box as shown sticks out of a round bubble.
	type Pic = { px: Uint8ClampedArray; w: number };
	type Note = (typeof data.notes)[number];
	function fit(el: HTMLElement, arg: { n: Note; pic: Pic | null }) {
		const run = () => {
			const { n, pic } = arg;
			const wrap = el.parentElement!;
			const h = (wrap.clientHeight * n.height) / m.height + 1;
			let px = 16;
			el.style.fontSize = `${px}px`;
			// A word too wide must show as overflow here (smaller font first); only at 12 px it may break.
			el.style.overflowWrap = 'normal';
			while (px > 12 && (el.scrollHeight > h || el.scrollWidth > el.clientWidth)) el.style.fontSize = `${--px}px`;
			el.style.overflowWrap = '';
			if (!pic || !wrap.clientWidth) return;
			const s = pic.w / m.width, k = pic.w / wrap.clientWidth; // picture pixels → copy pixels, screen pixels → copy pixels
			const c = noteTint(pic.px, pic.w, { x: n.x * s, y: n.y * s, width: n.width * s, height: n.height * s },
				{ x: el.offsetLeft * k, y: el.offsetTop * k, width: el.offsetWidth * k, height: el.offsetHeight * k });
			// The backdrop (::before) is the bubble colour, see-through over the blurred picture: gradients in the bubble stay.
			el.style.setProperty('--bg', c.color.replace(')', ' / 0.9)'));
			// Round: an ellipse 8% bigger than the box on each side, so the corners of the text stay on colour.
			// Relative to the box, not the font: on a phone the bubble is small and a fixed margin sticks out of it.
			el.style.borderRadius = c.oval ? '50%' : '';
			el.style.setProperty('--pad', c.oval ? '-8%' : '0');
			el.style.color = c.dark ? 'white' : 'black';
		};
		const ro = new ResizeObserver(run);
		ro.observe(el.parentElement!);
		return { update: (a: typeof arg) => { arg = a; run(); }, destroy: () => ro.disconnect() };
	}

	// A small copy of the picture to read bubble colours from.
	let img = $state<HTMLImageElement>();
	let loads = $state(0);
	let pic = $state.raw<Pic | null>(null);
	$effect(() => {
		void loads;
		if (!img?.complete || !img.naturalWidth || data.notesMode !== 'inline' || !data.notes.length) return;
		const s = Math.min(1, 800 / img.naturalWidth);
		const c = document.createElement('canvas');
		[c.width, c.height] = [Math.round(img.naturalWidth * s), Math.round(img.naturalHeight * s)];
		const ctx = c.getContext('2d', { willReadFrequently: true })!;
		ctx.drawImage(img, 0, 0, c.width, c.height);
		pic = { px: ctx.getImageData(0, 0, c.width, c.height).data, w: c.width };
	});

	// Admin: move a note (drag the box) or resize it (drag the corner). Kept here until Save, so many tries cost nothing.
	let editNotes = $state(false);
	type Box = { x: number; y: number; width: number; height: number };
	let edits = $state<Record<number, Box>>({});
	function drag(e: PointerEvent, id: number, n: Box, resize: boolean) {
		e.preventDefault();
		e.stopPropagation();
		const el = e.currentTarget as HTMLElement;
		el.setPointerCapture(e.pointerId);
		// Image pixels per screen pixel (the image keeps its aspect, so one number for both axes).
		const k = m.width / el.closest('.relative')!.getBoundingClientRect().width;
		const [sx, sy] = [e.clientX, e.clientY];
		const clamp = (v: number, lo: number, hi: number) => Math.round(Math.min(Math.max(v, lo), hi));
		const onmove = (ev: PointerEvent) => {
			const [dx, dy] = [(ev.clientX - sx) * k, (ev.clientY - sy) * k];
			edits[id] = resize
				? { ...n, width: clamp(n.width + dx, 8, m.width - n.x), height: clamp(n.height + dy, 8, m.height - n.y) }
				: { ...n, x: clamp(n.x + dx, 0, m.width - n.width), y: clamp(n.y + dy, 0, m.height - n.height) };
		};
		const onup = () => {
			el.removeEventListener('pointermove', onmove);
			el.removeEventListener('pointerup', onup);
			el.removeEventListener('pointercancel', onup);
		};
		el.addEventListener('pointermove', onmove);
		el.addEventListener('pointerup', onup);
		el.addEventListener('pointercancel', onup);
	}
	const changed = $derived(Object.keys(edits).length);
	function stopEditing() {
		if (changed && !confirm(t('Drop {n} unsaved note changes?', { n: changed }))) return;
		edits = {};
		editNotes = false;
	}

	// Lists under the image. The first one is what arrow keys and the image sides step through.
	const lists = $derived([
		...data.sets.map((s) => ({ key: `set${s.id}`, title: '', set: s, ids: s.ids })),
		{ key: 'variants', title: msg('Variants'), set: null, ids: data.variants }
	].filter((l) => l.set || l.ids.length));
	const near = (ids: number[], d: number) => ids[ids.indexOf(m.id) + d];
	const prev = $derived(lists[0] && near(lists[0].ids, -1));
	const next = $derived(lists[0] && near(lists[0].ids, 1));

	function onkeydown(e: KeyboardEvent) {
		const el = e.target as HTMLElement;
		if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return;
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

<div class="flex flex-col-reverse gap-6 lg:flex-row">
	<aside class="shrink-0 lg:w-64">
		<div class="flex items-center justify-between">
			<h2>{t('Tags')}</h2>
		</div>
		<ul class="mb-4 text-sm">
			{#each data.tags as tag (tag.name)}
				<li class={tag.type} title={tag.sources}><a href="/?q={encodeURIComponent(tag.name)}" class:italic={!tag.site}>{tag.name}</a> <span class="text-xs text-zinc-500">{tag.count}</span></li>
			{/each}
		</ul>
		{#if data.tags.some((x) => !x.site)}<p class="-mt-3 mb-4 text-xs text-zinc-500">{t('Italic = only the model sees it. Hover a tag for its sources.')}</p>{/if}
		<h2>{t('Info')}</h2>
		<p class="mb-4 text-sm">{m.width}×{m.height}, {m.ext}, {(m.size / 1024 / 1024).toFixed(1)} MB<br />{t('Rating: {r}', { r: t(RATING_LABEL[m.rating]) })}</p>
		<h2>{t('Sources')}</h2>
		<ul class="text-sm">
			{#each data.sources as s (s.url)}
				<li class="flex min-w-0 items-center gap-1">
					{s.site}: <a href={s.url} target="_blank" rel="noreferrer" class="inline-flex min-w-0 items-center gap-1"><span class="truncate">{s.id}</span><Icon name="external" size={12} /></a>
				</li>
			{/each}
		</ul>
	</aside>
	<section class="min-w-0 flex-1">
		<!-- Narrow screens (tags are below then): edge to edge (undo the page padding), centred when the height limits the width. -->
		<div class="-mx-4 -mt-3 flex justify-center lg:m-0 lg:block">
		{#if isVideo}
			<!-- svelte-ignore a11y_media_has_caption -->
			<video src="/file/{m.id}" controls loop style:--max-h={maxH} class="min-w-0 max-h-[90vh] max-w-full lg:max-h-(--max-h)"></video>
		{:else}
			<div class="relative inline-block min-w-0">
				<a href="/file/{m.id}"><img bind:this={img} onload={() => loads++} src="/file/{m.id}" alt={t('Media {id}', { id: m.id })} style:--max-h={maxH} class="block max-h-[90vh] max-w-full lg:max-h-(--max-h)" /></a>
				<!-- Touch screens: a tap on either side of the image goes forward. Back is the buttons only. -->
				{#if next}
					<a href="/media/{next}" class="absolute inset-y-0 left-0 hidden w-1/4 pointer-coarse:block" aria-label={t('Next')}></a>
					<a href="/media/{next}" class="absolute inset-y-0 right-0 hidden w-1/4 pointer-coarse:block" aria-label={t('Next')}></a>
				{/if}
				{#if editNotes}
					{#each data.notes as note (note.id)}
						{@const n = edits[note.id] ?? note}
						<!-- touch-none: a drag moves the box, not the page. -->
						<div role="presentation" onpointerdown={(e) => drag(e, note.id, n, false)}
							class="absolute cursor-move touch-none overflow-hidden border-2 border-dashed border-sky-400 bg-sky-400/20 p-0.5 text-xs leading-tight text-white [text-shadow:0_0_2px_black]"
							style:left={pct(n.x, m.width)} style:top={pct(n.y, m.height)}
							style:width={pct(n.width, m.width)} style:height={pct(n.height, m.height)}
						>
							{note.body}
							<span role="presentation" onpointerdown={(e) => drag(e, note.id, n, true)} title={t('Drag to resize')}
								class="absolute bottom-0 right-0 size-4 cursor-nwse-resize rounded-sm bg-sky-400 pointer-coarse:size-6"></span>
						</div>
					{/each}
				{:else if showNotes && data.notesMode === 'inline'}
					{#each shownNotes as n, i (i)}
						<!-- Text written over the original, like a scanlation. Box in % of the image, so it follows the shown size. -->
						<!-- A narrow box gets at least 4em (a word or two per line), around the same centre, but stays inside the picture. -->
						<!-- Long words: hyphens by the rules of `lang`; wrap-anywhere, as break-words does not shrink a flex item and the word stuck out. -->
						<div use:fit={{ n, pic }}
							lang={n.lang}
							class="absolute isolate flex items-center justify-center whitespace-pre-line hyphens-auto wrap-anywhere rounded-sm hover:z-10 p-0.5 before:absolute before:inset-[var(--pad,0)] before:-z-10 before:rounded-[inherit] before:bg-[var(--bg,rgb(255_255_255/0.95))] before:backdrop-blur-xs text-center leading-tight text-black"
							style:--w="max({pct(n.width, m.width)}, 4em)"
							style:left="clamp(0px, calc({pct(n.x + n.width / 2, m.width)} - var(--w) / 2), calc(100% - var(--w)))"
							style:width="var(--w)" style:top={pct(n.y, m.height)} style:min-height={pct(n.height, m.height)}
						>{n.body}</div>
					{/each}
				{:else if showNotes}
					{#each shownNotes as n, i (i)}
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
		</div>
		<div bind:clientHeight={below} bind:this={strips}>
				<!-- Tool panel: every action on this picture, in one row that wraps. -->
				<div class="mt-2 flex flex-wrap items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1 text-sm">
					<button class="btn btn-ghost btn-sm" disabled={sharing} onclick={() => share(false)} title={t('Share the file')} aria-label={t('Share the file')}><Icon name="share" /></button>
					{#if !isVideo && data.notes.length && !editNotes}
						<button class="btn btn-ghost btn-sm" disabled={sharing} onclick={() => share(true)} title={t('Share the picture with the notes drawn in')}><Icon name="share" />{t('With notes')}</button>
					{/if}
					{#if data.canSuggest && !editNotes}
						<form method="POST" action="?/retag" class="contents" use:enhance={() => async ({ update }) => update({ reset: false })}>
							<button class="btn btn-ghost btn-sm" disabled={suggesting} title={t('Tag again with the model')} aria-label={t('Tag again with the model')}><Icon name="autoTag" /></button>
						</form>
					{/if}
					{#if noteTools}
					{#if data.notes.length}
					<button class="btn btn-ghost btn-sm" onclick={() => (showNotes = !showNotes)} aria-pressed={showNotes} disabled={editNotes}>
						{showNotes ? t('Hide translation notes ({n})', { n: data.notes.length }) : t('Show translation notes ({n})', { n: data.notes.length })}
					</button>
					{/if}
					{#if showNotes && !editNotes && data.notes.some((n) => n.translation)}
						<button class="btn btn-ghost btn-sm" onclick={() => (showOriginal = !showOriginal)} aria-pressed={showOriginal}>
							{showOriginal ? t('Show translation') : t('Show original')}
						</button>
					{/if}
					{#if data.canTranslateNotes && !editNotes && data.notes.some((n) => !n.ocr)}
						{@const again = data.notes.some((n) => n.translated)}
						<form method="POST" action="?/translateNotes" class="contents" bind:this={autoForm} use:enhance={() => async ({ update }) => update({ reset: false })}>
							<button class="btn btn-ghost btn-sm" disabled={translating} title={t('Translate the text of the site notes into your language')}>
								<Icon name="translate" />{translating ? t('Translating…') : again ? t('Translate notes again') : t('Translate notes')}
							</button>
						</form>
					{:else if data.canTranslate && !editNotes}
						{@const again = data.notes.some((n) => n.ocr)}
						<form method="POST" action="?/translate" class="contents" bind:this={autoForm} use:enhance={() => async ({ update }) => update({ reset: false })}>
							<button class="btn btn-ghost btn-sm" disabled={translating}
								title={again ? t('Read the text and translate again (replaces the earlier translation)') : t('Read the text on the picture and translate it')}>
								<Icon name="translate" />{translating ? t('Translating…') : again ? t('Translate again') : t('Translate')}
							</button>
						</form>
					{/if}
					{#if data.sets.length && (data.canTranslate || data.canTranslateNotes) && !editNotes}
						<form method="POST" action="?/autoTranslate" class="contents" use:enhance={() => async ({ update }) => update({ reset: false })}>
							<button class="btn btn-ghost btn-sm" aria-pressed={data.autoTranslate} title={t('Translate each page of a set when it opens')}>
								<Icon name={data.autoTranslate ? 'translate' : 'translateOff'} />{data.autoTranslate ? t('Auto-translate: on') : t('Auto-translate: off')}
							</button>
						</form>
					{/if}
					{#if job?.kind !== 'retag' && job?.state === 'done'}<span role="status" class="text-xs text-zinc-400">{t('Text boxes translated: {n}', { n: job.n ?? 0 })}</span>{/if}
					{#if job?.kind !== 'retag' && job?.state === 'failed'}<span role="alert" class="text-xs text-red-400">{t('Translation failed: {e}', { e: job.error ?? '' })}</span>{/if}
					{#if data.notes.length && data.canEditNotes}
						{#if !editNotes}
							<button class="btn btn-ghost btn-sm" onclick={() => { editNotes = true; showNotes = true; }} title={t('Move and resize notes')} aria-label={t('Move and resize notes')}><Icon name="edit" /></button>
						{:else}
							<form method="POST" action="?/note" class="contents"
								use:enhance={() => async ({ result, update }) => { await update(); if (result.type === 'success') { edits = {}; editNotes = false; } }}>
								{#each Object.entries(edits) as [id, b] (id)}
									<input type="hidden" name="id" value={id} /><input type="hidden" name="x" value={b.x} /><input type="hidden" name="y" value={b.y} />
									<input type="hidden" name="width" value={b.width} /><input type="hidden" name="height" value={b.height} />
								{/each}
								<button class="btn btn-sm" disabled={!changed} title={t('Save note changes')} aria-label={t('Save note changes')}><Icon name="save" />{t('Save ({n})', { n: changed })}</button>
							</form>
							<button class="btn btn-ghost btn-sm" onclick={stopEditing} title={t('Cancel')} aria-label={t('Cancel')}><Icon name="close" /></button>
							<span class="text-xs text-zinc-400">{t('Drag a box to move it, its corner to resize it.')}</span>
						{/if}
					{/if}
					{/if}
					{#if suggesting}<span role="status" class="text-xs text-zinc-400">{t('The model is tagging this…')}</span>{/if}
					{#if job?.kind === 'retag' && job.state === 'failed'}<span role="alert" class="text-xs text-red-400">{t('Tagging failed: {e}', { e: job.error ?? '' })}</span>{/if}
					{#if form && 'busy' in form}<span role="alert" class="text-xs text-red-400">{t('Busy with this picture already')}</span>{/if}
				</div>
		{#each lists as l (l.key)}
			{@const p = near(l.ids, -1)}
			{@const n = near(l.ids, 1)}
			<section class="mt-3">
				<div class="mb-1 flex flex-wrap items-center gap-2 text-sm text-zinc-400">
					<a href={p ? `/media/${p}` : undefined} class="btn btn-ghost btn-sm" class:opacity-30={!p} aria-disabled={!p} title={t('Previous')} aria-label={t('Previous')}><Icon name="prev" /></a>
					<a href={n ? `/media/${n}` : undefined} class="btn btn-ghost btn-sm" class:opacity-30={!n} aria-disabled={!n} title={t('Next')} aria-label={t('Next')}><Icon name="next" /></a>
					{#if l.set}
						<a href="/sets/{l.set.id}">{l.set.title}</a> · {t('page {n} of {total}', { n: l.set.page, total: l.set.total })}
						<MissingPages setId={l.set.id} missing={l.set.missing} total={l.set.total} queued={l.set.queued} canFetch={data.canFetch} />
					{:else}
						<h2 class="m-0">{t(l.title)}</h2>
						{#if l.key === 'variants' && data.canFetch}
							{#if naming}
								<form method="POST" action="?/makeSet" class="flex items-center gap-1">
									<!-- svelte-ignore a11y_autofocus -->
									<input class="input input-sm" name="title" required autofocus placeholder={t('Set title')} aria-label={t('Set title')} />
									<button class="btn btn-sm" title={t('Make a set of these pictures')} aria-label={t('Make a set of these pictures')}><Icon name="sets" /></button>
									<button type="button" class="btn btn-ghost btn-sm" onclick={() => (naming = false)} title={t('Cancel')} aria-label={t('Cancel')}><Icon name="close" /></button>
								</form>
							{:else}
								<button type="button" class="btn btn-ghost btn-sm" onclick={() => (naming = true)} title={t('These are pages of one comic: make a set')} aria-label={t('Make a set')}><Icon name="sets" /></button>
							{/if}
						{/if}
						{#if form?.error}<span role="alert" class="text-red-400">{t(form.error)}</span>{/if}
					{/if}
				</div>
				<!-- One row that scrolls sideways: its height never changes, so the image size stays the same. -->
				<div class="flex gap-2 overflow-x-auto pb-1">
					{#each l.ids as id (id)}
						<a href="/media/{id}" aria-current={id === m.id ? 'page' : undefined} class="flex size-20 shrink-0 items-center justify-center rounded-md bg-zinc-900 {id === m.id ? 'ring-2 ring-sky-400' : ''}"><img src="/thumb/{id}" alt={t('Media {id}', { id })} loading="lazy" class="max-h-full max-w-full" /></a>
					{/each}
				</div>
			</section>
		{/each}
		</div>
		{#each data.commentary as c, i (i)}
			<section class="card mt-4 max-w-3xl">
				<h2>{t("Artist's commentary")}</h2>
				{#if c.title}<h3 class="font-semibold">{c.title}</h3>{/if}
				{#if c.body}<p class="whitespace-pre-line text-sm">{#each linkParts(c.body) as part, j (j)}{#if part.href}<a href={part.href} target="_blank" rel="noreferrer">{part.text}</a>{:else}{part.text}{/if}{/each}</p>{/if}
				{#if c.titleEn || c.bodyEn}
					<h3 class="mt-3 text-sm text-zinc-400">{t('Translation')}</h3>
					{#if c.titleEn}<p class="font-semibold">{c.titleEn}</p>{/if}
					{#if c.bodyEn}<p class="whitespace-pre-line text-sm">{#each linkParts(c.bodyEn) as part, j (j)}{#if part.href}<a href={part.href} target="_blank" rel="noreferrer">{part.text}</a>{:else}{part.text}{/if}{/each}</p>{/if}
				{/if}
			</section>
		{/each}
	</section>
</div>
