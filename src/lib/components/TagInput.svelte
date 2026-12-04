<script lang="ts">
	// Search box with tag autocomplete. Without JS it is a plain text input.
	let { value = $bindable('') }: { value?: string } = $props();

	type Suggestion = { name: string; type: string; count: number };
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
		if (!w || w.word.includes(':')) return close();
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

<div class="tag-input">
	<input
		bind:this={input}
		bind:value
		name="q"
		type="search"
		placeholder="tag1 -tag2 {'{'}a ~ b{'}'} rating:g"
		autocomplete="off"
		role="combobox"
		aria-label="Search tags"
		aria-expanded={suggestions.length > 0}
		aria-controls="tag-suggestions"
		aria-activedescendant={active >= 0 ? `tag-s-${active}` : undefined}
		oninput={onInput}
		onkeydown={onKey}
		onblur={() => setTimeout(close, 150)}
	/>
	{#if suggestions.length}
		<ul id="tag-suggestions" role="listbox">
			{#each suggestions as s, i (s.name)}
				<li id="tag-s-{i}" role="option" aria-selected={i === active} class:active={i === active} class={s.type}>
					<button type="button" tabindex="-1" onmousedown={(e) => e.preventDefault()} onclick={() => pick(s)}>
						<span>{s.name}</span><span class="count">{s.count}</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.tag-input { position: relative; flex: 1; }
	input { width: 100%; }
	ul { position: absolute; z-index: 10; left: 0; right: 0; margin: 0; padding: 0; list-style: none; background: var(--bg2); border: 1px solid var(--line); }
	button { all: unset; display: flex; justify-content: space-between; width: 100%; padding: 0.3rem 0.5rem; cursor: pointer; box-sizing: border-box; }
	li.active, li:hover { background: var(--line); }
	.count { opacity: 0.6; }
</style>
