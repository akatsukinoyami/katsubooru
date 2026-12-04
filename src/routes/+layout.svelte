<script lang="ts">
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';

	let { children, data } = $props();
	const tab = (on: boolean) =>
		`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-sm no-underline ${on ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'}`;
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>booru-mirror</title>
</svelte:head>

<header class="sticky top-0 z-20 flex items-center gap-1 border-b border-zinc-800 bg-zinc-900 px-4 py-2">
	<strong class="mr-2 text-zinc-100">booru-mirror</strong>
	<a href="/" class={tab(page.url.pathname === '/' || page.url.pathname.startsWith('/media'))}><Icon name="search" />Search</a>
	{#if data.isAdmin}
		<a href="/admin" class={tab(page.url.pathname.startsWith('/admin'))}><Icon name="settings" />Admin</a>
	{/if}
	<span class="flex-1"></span>
	{#if data.loggedIn}
		<form method="POST" action="/logout"><button class="btn btn-ghost btn-sm"><Icon name="logout" />Log out</button></form>
	{:else}
		<a href="/login" class="btn btn-ghost btn-sm"><Icon name="login" />Log in</a>
	{/if}
</header>

<main class="w-full px-4 py-3">{@render children()}</main>
