<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';

	let { data, form } = $props();
	const fmt = (t: number | null) => (t ? new Date(t * 1000).toLocaleString() : 'pending');
</script>

<div class="mb-3 flex flex-wrap items-center gap-1">
	<h1 class="mb-0 mr-3">Admin</h1>
	<a href="/admin/sources" class="btn btn-ghost"><Icon name="source" />Sources and API keys</a>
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
	<thead><tr><th>Query</th><th class="wide">Progress per source</th><th></th></tr></thead>
	<tbody>
		{#each data.subscriptions as s (s.id)}
			<tr class:opacity-50={!s.enabled}>
				<td data-label="Query"><a href="/?q={encodeURIComponent(s.query)}">{s.query}</a></td>
				<td class="wide" data-label="Progress"><div>
					{#each data.states.filter((x) => x.subscriptionId === s.id) as st (st.source)}
						<div class="flex items-center gap-1.5">
							{st.source}: id &gt; {st.maxSeenId}, checked {fmt(st.lastCheckAt)}
							{#if st.skipped}<span class="text-amber-400">skipped</span>
							{:else if st.lastError}<span class="inline-flex cursor-help items-center gap-1 text-red-400" title={st.lastError}><Icon name="error" />error</span>{/if}
						</div>
						{#if st.skipped}<p class="mb-1 text-xs text-amber-400">{st.lastError}</p>{/if}
					{:else}
						<em class="text-zinc-500">waiting for worker</em>
					{/each}
				</div></td>
				<td>
					<div class="flex">
						<form method="POST" action="?/checkNow" use:enhance><input type="hidden" name="id" value={s.id} /><button class="btn btn-run btn-sm"><Icon name="reload" />Check now</button></form>
						<form method="POST" action="?/toggle" use:enhance><input type="hidden" name="id" value={s.id} /><button class="btn btn-ghost btn-sm"><Icon name={s.enabled ? 'pause' : 'play'} />{s.enabled ? 'Pause' : 'Resume'}</button></form>
						<form method="POST" action="?/remove" use:enhance><input type="hidden" name="id" value={s.id} /><button class="btn btn-danger btn-sm"><Icon name="delete" />Remove</button></form>
					</div>
				</td>
			</tr>
		{/each}
	</tbody>
</table>
