<script lang="ts">
	// Search box with tag autocomplete. Without JS it is a plain text input.
	let {
		value = $bindable(''),
		name = 'q',
		label = '',
		placeholder = 'tag1 -tag2 {a ~ b} rating:g'
	}: { value?: string; name?: string; label?: string; placeholder?: string } = $props();

	// Unique per input: a page can have several.
	const uid = $props.id();
	// typed: the word was on the wrong keyboard layout; shown crossed out before the tag.
	type Suggestion = { name: string; type: string; count?: number; typed?: string };
	let suggestions = $state<Suggestion[]>([]);
	let active = $state(-1);
	let input: HTMLInputElement;
	let timer: ReturnType<typeof setTimeout>;

	// The word under the cursor, without the `-`, `{`, `~` around it.
	function currentWord() {
		const before = value.slice(0, input.selectionStart ?? value.length);
		const m = before.match(/[-{~]?([^\s{}~-][^\s{}~]*)$/);
		return m ? { word: m[1], start: before.length - m[1].length, end: before.length } : null;
	}

	function onInput() {
		clearTimeout(timer);
		const w = currentWord();
		if (!w || (w.word.includes(':') && !/^(source|has|order):/.test(w.word))) return close();
		timer = setTimeout(async () => {
			suggestions = await (await fetch(`/api/tags?q=${encodeURIComponent(w.word)}`)).json();
			active = -1;
		}, 150);
	}

	function pick(s: Suggestion) {
		const w = currentWord();
		if (!w) return;
		const after = value.slice(w.end).replace(/^\S*/, '');
		value = value.slice(0, w.start) + s.name + ' ' + after.trimStart();
		close();
		input.focus();
	}

	function close() {
		suggestions = [];
		active = -1;
	}

	function onKey(e: KeyboardEvent) {
		if (!suggestions.length) return;
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			const n = suggestions.length;
			active = (active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
		} else if ((e.key === 'Enter' || e.key === 'Tab') && active >= 0) {
			e.preventDefault();
			pick(suggestions[active]);
		} else if (e.key === 'Escape') close();
	}
</script>

<div class="relative flex-1">
	<input
		bind:this={input}
		bind:value
		class="input"
		{name}
		type="search"
		{placeholder}
		autocomplete="off"
		role="combobox"
		aria-label={label}
		aria-expanded={suggestions.length > 0}
		aria-controls="{uid}-list"
		aria-activedescendant={active >= 0 ? `${uid}-${active}` : undefined}
		oninput={onInput}
		onkeydown={onKey}
		onblur={() => setTimeout(close, 150)}
	/>
	{#if suggestions.length}
		<ul id="{uid}-list" role="listbox" class="absolute inset-x-0 z-10 mt-1 overflow-hidden rounded-md border border-zinc-700 bg-zinc-900 text-sm shadow-lg">
			{#each suggestions as s, i (s.name)}
				<li id="{uid}-{i}" role="option" aria-selected={i === active} class="{s.type} {i === active ? 'bg-zinc-800' : 'hover:bg-zinc-800'}">
					<button type="button" tabindex="-1" class="flex w-full cursor-pointer justify-between px-2.5 py-1.5" onmousedown={(e) => e.preventDefault()} onclick={() => pick(s)}>
						<span>{#if s.typed}<s class="text-zinc-500">{s.typed}</s>{" → "}{/if}{s.name}</span><span class="text-zinc-500">{s.count ?? ''}</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>
