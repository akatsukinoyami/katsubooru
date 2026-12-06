<script lang="ts">
	import { t } from '#lib/t.ts';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import { ADMIN_PAGES } from '#lib/adminPages.ts';

	let { children, data } = $props();
	const pages = $derived(ADMIN_PAGES.filter((p) => data.perms.includes(p.perm)));
	const here = (href: string) => (href === '/admin' ? page.url.pathname === '/admin' : page.url.pathname.startsWith(href));
</script>

{@render children()}

<!-- Portrait screens: the admin pages as a bar at the bottom, where the thumb is. The spacer keeps the page end above it. -->
<div class="hidden h-16 portrait:block"></div>
<nav class="fixed inset-x-0 bottom-0 z-20 hidden border-t border-zinc-800 bg-zinc-900 pb-[env(safe-area-inset-bottom)] portrait:flex" aria-label={t('Admin')}>
	{#each pages as p (p.href)}
		<a href={p.href} aria-current={here(p.href) ? 'page' : undefined} title={t(p.label)}
			class="flex min-w-0 flex-1 flex-col items-center gap-0.5 py-1.5 text-[10px] no-underline {here(p.href) ? 'text-sky-400' : 'text-zinc-400'}">
			<Icon name={p.icon} size={22} /><span class="max-w-full truncate px-0.5">{t(p.short)}</span>
		</a>
	{/each}
</nav>
