<script lang="ts">
	import { t } from '#lib/t.ts';
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import { msg } from '#lib/i18n.ts';

	let { data, form } = $props();
	const size = (b: number | null) => (b == null ? '…' : b < 1024 ** 3 ? `${(b / 1024 ** 2).toFixed(0)} MB` : `${(b / 1024 ** 3).toFixed(1)} GB`);
	const fmt = (at: number | null) => (at ? new Date(at * 1000).toLocaleString() : t('pending'));
	let editing = $state<number | null>(null);
	// Keep the sort in the action URL: a form post without JS reloads the page from this URL.
	const act = (name: string) => `?/${name}&sort=${data.sort}`;
	// The same permissions guard these pages in hooks.server.ts.
	const PAGES = [
		{ href: '/admin/sources', icon: 'source', label: msg('Sources and API keys'), perm: 'sources.edit' },
		{ href: '/admin/tags', icon: 'tags', label: msg('Tags'), perm: 'tags.edit' },
		{ href: '/admin/maintenance', icon: 'maintenance', label: msg('Maintenance'), perm: 'maintenance' },
		{ href: '/admin/log', icon: 'log', label: msg('Log'), perm: 'log.view' },
		{ href: '/admin/users', icon: 'users', label: msg('Users'), perm: 'users.manage' }
	] as const;
</script>

<div class="mb-3 flex flex-wrap items-center gap-1">
	<h1 class="mb-0 mr-3">{t('Admin')}</h1>
	{#each PAGES as p (p.href)}
		{#if data.perms.includes(p.perm)}<a href={p.href} class="btn btn-ghost"><Icon name={p.icon} />{t(p.label)}</a>{/if}
	{/each}
	<span class="flex-1"></span>
	<span class="text-sm text-zinc-400">{t('media: {media} · posts: {posts} · tags: {tags}', { media: data.totals?.media ?? 0, posts: data.totals?.posts ?? 0, tags: data.totals?.tags ?? 0 })} · {size(data.totals?.bytes ?? 0)}</span>
</div>

<h2>{t('Subscriptions')}</h2>
<form method="POST" action={act('add')} use:enhance class="mb-3 flex max-w-xl items-center gap-2">
	<input class="input" name="query" placeholder={t('tag query, e.g. cat_ears')} required aria-label={t('New subscription query')} />
	<button class="btn"><Icon name="add" />{t('Add')}</button>
</form>
{#if form?.error}<p role="alert" class="mb-3 text-sm text-red-400">{t(form.error, form.vars)}</p>{/if}
{#if form?.warning}<p role="status" class="mb-3 text-sm text-amber-400">{t(form.warning, form.vars)}</p>{/if}

<table class="tbl">
	<thead><tr>
		<th class="sm:min-w-80"><a href="?sort=name" class={data.sort === 'name' ? 'text-zinc-100' : 'text-zinc-400'}>{t('Query')}{data.sort === 'name' ? ' ↑' : ''}</a></th>
		<th><a href="?sort=stars" class={data.sort === 'stars' ? 'text-zinc-100' : 'text-zinc-400'}>{t('Stars')}{data.sort === 'stars' ? ' ↓' : ''}</a></th>
		<th><a href="?sort=date" class={data.sort === 'date' ? 'text-zinc-100' : 'text-zinc-400'}>{t('Added')}{data.sort === 'date' ? ' ↓' : ''}</a></th>
		<th title={t('Size of the pictures this query finds. A picture two queries find counts in both.')}>{t('Size ({all} all)', { all: size(data.totals?.bytes ?? 0) })}</th>
		<th class="wide">{t('Sources')}</th><th></th>
	</tr></thead>
	<tbody>
		{#each data.subscriptions as s (s.id)}
			<tr class:opacity-50={!s.enabled}>
				<td data-label={t('Query')} class="sm:min-w-80">
					{#if editing === s.id}
						<form method="POST" action={act('edit')} class="flex items-center gap-1"
							use:enhance={() => async ({ result, update }) => { await update(); if (result.type === 'success') editing = null; }}>
							<input type="hidden" name="id" value={s.id} />
							<!-- svelte-ignore a11y_autofocus -->
							<input class="input min-w-0 flex-1" name="query" value={s.query} required autofocus aria-label={t('Query')} />
							<button class="btn btn-sm" title={t('Save; every site checks this query again from the start')} aria-label={t('Save query')}><Icon name="save" /></button>
							<button type="button" class="btn btn-ghost btn-sm" title={t('Cancel')} aria-label={t('Cancel editing')} onclick={() => (editing = null)}><Icon name="close" /></button>
						</form>
					{:else}
						<span class="inline-flex items-center gap-1.5">
							<a href="/?q={encodeURIComponent(s.query)}">{s.query}</a>
							<button class="cursor-pointer text-zinc-400 hover:text-zinc-100" title={t('Edit query')} aria-label={t('Edit query {q}', { q: s.query })} onclick={() => (editing = s.id)}><Icon name="edit" size={14} /></button>
						</span>
					{/if}
				</td>
				<td data-label={t('Stars')}>
					<form method="POST" action={act('stars')} use:enhance class="flex">
						<input type="hidden" name="id" value={s.id} />
						{#each [1, 2, 3, 4, 5] as n (n)}
							<button name="stars" value={n} class="cursor-pointer {n <= s.stars ? 'text-amber-400' : 'text-zinc-600 hover:text-zinc-300'}"
								title={n === s.stars ? t('Clear stars') : t('{n} of 5', { n })} aria-label={t('Stars for {q}: {n}', { n, q: s.query })} aria-pressed={n === s.stars}>
								<Icon name={n <= s.stars ? 'star' : 'starOff'} size={16} />
							</button>
						{/each}
					</form>
				</td>
				<td data-label={t('Added')} class="text-zinc-400">{s.createdAt.toLocaleDateString()}</td>
				<td data-label={t('Size')} class="text-zinc-400" title={s.bytes == null ? t('Counted by the worker soon') : undefined}>{size(s.bytes)}</td>
				<td class="wide" data-label={t('Sources')}><div class="relative flex flex-wrap gap-1">
					{#each data.states.filter((x) => x.subscriptionId === s.id) as st (st.source)}
						{@const state = !st.enabled ? msg('off') : st.lastError ? msg('error') : st.lastCheckAt ? msg('ok') : msg('pending')}
						{@const info = `${st.source}: ${t(state)}\n${t('last seen id:')} ${st.maxSeenId}\n${t('checked:')} ${fmt(st.lastCheckAt)}${st.lastError ? `\n${t('error:')} ${st.lastError}` : ''}`}
						<span class="pill pill-{state}">
							<form method="POST" action={act('toggleSource')} use:enhance class="contents">
								<input type="hidden" name="id" value={s.id} /><input type="hidden" name="source" value={st.sourceId} /><input type="hidden" name="on" value={st.enabled ? '0' : '1'} />
								<button class="cursor-pointer opacity-70 hover:opacity-100" title={st.enabled ? t('Stop checking {site} for this query', { site: st.source }) : t('Start checking {site} for this query', { site: st.source })} aria-label={st.enabled ? t('Turn off {site}', { site: st.source }) : t('Turn on {site}', { site: st.source })}><Icon name={st.enabled ? 'pause' : 'play'} size={12} /></button>
							</form>
							{st.source}
							<!-- Same as translation notes: text shows on hover, or on tap (focus) on a phone. Under all pills, so it stays on screen. -->
							<button type="button" class="group cursor-help opacity-70 outline-none hover:opacity-100 focus:opacity-100" aria-label={info}>
								<Icon name="info" size={12} />
								<span class="pointer-events-none absolute left-0 top-full z-10 mt-1 hidden w-max max-w-full whitespace-pre-line rounded-md border border-zinc-700 bg-zinc-900 p-2 text-left text-xs text-zinc-100 group-hover:block group-focus:block">{info}</span>
							</button>
						</span>
					{:else}
						<em class="text-zinc-500">{t('waiting for worker')}</em>
					{/each}
				</div></td>
				<td>
					<div class="flex">
						{#if data.perms.includes('subs.check')}<form method="POST" action={act('checkNow')} use:enhance><input type="hidden" name="id" value={s.id} /><button class="btn btn-run btn-sm" title={t('Check now')} aria-label={t('Check {q} now', { q: s.query })}><Icon name="reload" /></button></form>{/if}
						<form method="POST" action={act('toggle')} use:enhance><input type="hidden" name="id" value={s.id} /><button class="btn btn-ghost btn-sm" title={s.enabled ? t('Pause') : t('Resume')} aria-label={s.enabled ? t('Pause {q}', { q: s.query }) : t('Resume {q}', { q: s.query })}><Icon name={s.enabled ? 'pause' : 'play'} /></button></form>
						<form method="POST" action={act('remove')} use:enhance><input type="hidden" name="id" value={s.id} /><button class="btn btn-danger btn-sm" title={t('Remove')} aria-label={t('Remove {q}', { q: s.query })}><Icon name="delete" /></button></form>
					</div>
				</td>
			</tr>
		{/each}
	</tbody>
</table>
