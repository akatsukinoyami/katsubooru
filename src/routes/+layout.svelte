<script lang="ts">
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';

	let { children, data } = $props();
	const tab = (on: boolean) =>
		`inline-flex h-7 items-center rounded-md px-2.5 no-underline ${on ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'}`;
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<!-- The only <title>: one per page leaves the old text after client navigation. Pages give `title` in their data. -->
	<title>{page.data.title ? `${page.data.title} · KatsuBooru` : 'KatsuBooru'}</title>
</svelte:head>

<header class="sticky top-0 z-20 flex items-center gap-1 border-b border-zinc-800 bg-zinc-900 px-4 py-2">
	<a href="/" class="mr-2 flex items-center gap-2 no-underline"><img src={favicon} alt="" class="size-6" /><strong class="text-zinc-100">KatsuBooru</strong></a>
	<a href="/" class={tab(page.url.pathname === '/' || page.url.pathname.startsWith('/media'))} title="Posts" aria-label="Posts"><Icon name="posts" size={22} /></a>
	<a href="/sets" class={tab(page.url.pathname.startsWith('/sets'))} title="Sets" aria-label="Sets"><Icon name="sets" size={22} /></a>
	<span class="flex-1"></span>
	<a href="/settings" class={tab(page.url.pathname.startsWith('/settings'))} title="Settings" aria-label="Settings"><Icon name="settings" size={22} /></a>
	{#if data.isAdmin}
		<a href="/admin" class={tab(page.url.pathname.startsWith('/admin'))} title="Admin" aria-label="Admin"><Icon name="admin" size={22} /></a>
	{/if}
	{#if data.user}
		<form method="POST" action="/logout"><button class={tab(false)} title="Log out ({data.user})" aria-label="Log out ({data.user})"><Icon name="logout" size={22} /></button></form>
	{:else}
		<a href="/login" class={tab(page.url.pathname === '/login')} title="Log in" aria-label="Log in"><Icon name="login" size={22} /></a>
	{/if}
</header>

<main class="w-full px-4 py-3">{@render children()}</main>
