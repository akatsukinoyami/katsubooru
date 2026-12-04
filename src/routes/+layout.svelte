<script lang="ts">
	import favicon from '#lib/assets/favicon.svg';

	let { children, data } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>booru-mirror</title>
</svelte:head>

<nav>
	<a href="/">Search</a>
	{#if data.isAdmin}<a href="/admin">Admin</a>{/if}
	<span class="spacer"></span>
	{#if data.loggedIn}
		<form method="POST" action="/logout"><button>Log out</button></form>
	{:else}
		<a href="/login">Log in</a>
	{/if}
</nav>

<main>{@render children()}</main>

<style>
	:global(:root) { --bg: #16161a; --bg2: #222228; --fg: #e8e8ec; --line: #34343c; --accent: #7aa2ff; color-scheme: dark; }
	:global(body) { margin: 0; font: 15px/1.4 system-ui, sans-serif; background: var(--bg); color: var(--fg); }
	:global(a) { color: var(--accent); }
	:global(input, button, select) { font: inherit; padding: 0.35rem 0.5rem; background: var(--bg2); color: var(--fg); border: 1px solid var(--line); border-radius: 4px; }
	:global(button) { cursor: pointer; }
	:global(table) { border-collapse: collapse; }
	:global(td, th) { padding: 0.3rem 0.6rem; border-bottom: 1px solid var(--line); text-align: left; }
	:global(.artist, .artist a) { color: #f0a050; }
	:global(.character, .character a) { color: #60c060; }
	:global(.copyright, .copyright a) { color: #c080f0; }
	:global(.meta, .meta a) { color: #e0d060; }
	nav { display: flex; gap: 1rem; align-items: center; padding: 0.5rem 1rem; border-bottom: 1px solid var(--line); }
	nav form { margin: 0; }
	.spacer { flex: 1; }
	main { padding: 1rem; }
</style>
