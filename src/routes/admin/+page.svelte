<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';

	let { data, form } = $props();
	const fmt = (t: number | null) => (t ? new Date(t * 1000).toLocaleString() : 'pending');
	let editing = $state<number | null>(null);
</script>

<div class="mb-3 flex flex-wrap items-center gap-1">
	<h1 class="mb-0 mr-3">Admin</h1>
	<a href="/admin/sources" class="btn btn-ghost"><Icon name="source" />Sources and API keys</a>
	<a href="/admin/tags" class="btn btn-ghost"><Icon name="tags" />Tags</a>
	<a href="/admin/maintenance" class="btn btn-ghost"><Icon name="maintenance" />Maintenance</a>
	<span class="flex-1"></span>
	<span class="text-sm text-zinc-400">{data.totals?.media} media · {data.totals?.posts} posts · {data.totals?.tags} tags</span>
</div>

<h2>Subscriptions</h2>
<form method="POST" action="?/add" use:enhance class="mb-3 flex max-w-xl items-center gap-2">
	<input class="input" name="query" placeholder="tag query, e.g. cat_ears" required aria-label="New subscription query" />
	<button class="btn"><Icon name="add" />Add</button>
</form>
{#if form?.error}<p role="alert" class="mb-3 text-sm text-red-400">{form.error}</p>{/if}

<table class="tbl">
	<thead><tr>
		<th class="sm:min-w-80"><a href="?sort=name" class={data.sort === 'name' ? 'text-zinc-100' : 'text-zinc-400'}>Query{data.sort === 'name' ? ' ↑' : ''}</a></th>
		<th><a href="?sort=date" class={data.sort === 'date' ? 'text-zinc-100' : 'text-zinc-400'}>Added{data.sort === 'date' ? ' ↓' : ''}</a></th>
		<th class="wide">Progress per source</th><th></th>
	</tr></thead>
	<tbody>
		{#each data.subscriptions as s (s.id)}
			<tr class:opacity-50={!s.enabled}>
				<td data-label="Query" class="sm:min-w-80">
					{#if editing === s.id}
						<form method="POST" action="?/edit" class="flex items-center gap-1"
							use:enhance={() => async ({ result, update }) => { await update(); if (result.type === 'success') editing = null; }}>
							<input type="hidden" name="id" value={s.id} />
							<!-- svelte-ignore a11y_autofocus -->
							<input class="input min-w-0 flex-1" name="query" value={s.query} required autofocus aria-label="Query" />
							<button class="btn btn-sm" title="Save; every site checks this query again from the start" aria-label="Save query"><Icon name="save" /></button>
							<button type="button" class="btn btn-ghost btn-sm" title="Cancel" aria-label="Cancel editing" onclick={() => (editing = null)}><Icon name="close" /></button>
						</form>
					{:else}
						<span class="inline-flex items-center gap-1.5">
							<a href="/?q={encodeURIComponent(s.query)}">{s.query}</a>
							<button class="cursor-pointer text-zinc-400 hover:text-zinc-100" title="Edit query" aria-label="Edit query {s.query}" onclick={() => (editing = s.id)}><Icon name="edit" size={14} /></button>
						</span>
					{/if}
				</td>
				<td data-label="Added" class="text-zinc-400">{s.createdAt.toLocaleDateString()}</td>
				<td class="wide" data-label="Progress"><div>
					{#each data.states.filter((x) => x.subscriptionId === s.id) as st (st.source)}
						<div class="flex items-center gap-1.5" class:opacity-50={!st.enabled}>
							<form method="POST" action="?/toggleSource" use:enhance class="contents">
								<input type="hidden" name="id" value={s.id} /><input type="hidden" name="source" value={st.sourceId} /><input type="hidden" name="on" value={st.enabled ? '0' : '1'} />
								<button class="cursor-pointer text-zinc-400 hover:text-zinc-100" title="{st.enabled ? 'Stop' : 'Start'} checking {st.source} for this query" aria-label="{st.enabled ? 'Turn off' : 'Turn on'} {st.source}"><Icon name={st.enabled ? 'pause' : 'play'} size={14} /></button>
							</form>
							{st.source}: id &gt; {st.maxSeenId}, checked {fmt(st.lastCheckAt)}
							{#if st.lastError}<span class="inline-flex cursor-help items-center gap-1 text-red-400" title={st.lastError}><Icon name="error" />error</span>{/if}
						</div>
					{:else}
						<em class="text-zinc-500">waiting for worker</em>
					{/each}
				</div></td>
				<td>
					<div class="flex">
						<form method="POST" action="?/checkNow" use:enhance><input type="hidden" name="id" value={s.id} /><button class="btn btn-run btn-sm" title="Check now" aria-label="Check {s.query} now"><Icon name="reload" /></button></form>
						<form method="POST" action="?/toggle" use:enhance><input type="hidden" name="id" value={s.id} /><button class="btn btn-ghost btn-sm" title={s.enabled ? 'Pause' : 'Resume'} aria-label="{s.enabled ? 'Pause' : 'Resume'} {s.query}"><Icon name={s.enabled ? 'pause' : 'play'} /></button></form>
						<form method="POST" action="?/remove" use:enhance><input type="hidden" name="id" value={s.id} /><button class="btn btn-danger btn-sm" title="Remove" aria-label="Remove {s.query}"><Icon name="delete" /></button></form>
					</div>
				</td>
			</tr>
		{/each}
	</tbody>
</table>
