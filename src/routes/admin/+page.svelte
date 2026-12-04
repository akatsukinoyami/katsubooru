<script lang="ts">
	import { enhance } from '$app/forms';

	let { data, form } = $props();
	const fmt = (t: number | null) => (t ? new Date(t * 1000).toLocaleString() : 'pending');
</script>

<h1>Admin</h1>
<p><a href="/admin/sources">Sources and API keys</a> · <a href="/admin/maintenance">Maintenance</a></p>
<p>{data.totals?.media} media · {data.totals?.posts} posts · {data.totals?.tags} tags</p>

<h2>Subscriptions</h2>
<form method="POST" action="?/add" use:enhance class="row">
	<input name="query" placeholder="tag query, e.g. cat_ears" required aria-label="New subscription query" />
	<button>Add</button>
	{#if form?.error}<span role="alert">{form.error}</span>{/if}
</form>

<table>
	<thead><tr><th>Query</th><th>Progress per source</th><th></th></tr></thead>
	<tbody>
		{#each data.subscriptions as s (s.id)}
			<tr class:off={!s.enabled}>
				<td><a href="/?q={encodeURIComponent(s.query)}">{s.query}</a></td>
				<td>
					{#each data.states.filter((x) => x.subscriptionId === s.id) as st (st.source)}
						<div>
							{st.source}: id &gt; {st.maxSeenId}, checked {fmt(st.lastCheckAt)}
							{#if st.lastError}<span class="err" title={st.lastError}>error</span>{/if}
						</div>
					{:else}
						<em>waiting for worker</em>
					{/each}
				</td>
				<td class="row">
					<form method="POST" action="?/checkNow" use:enhance><input type="hidden" name="id" value={s.id} /><button>Check now</button></form>
					<form method="POST" action="?/toggle" use:enhance><input type="hidden" name="id" value={s.id} /><button>{s.enabled ? 'Pause' : 'Resume'}</button></form>
					<form method="POST" action="?/remove" use:enhance><input type="hidden" name="id" value={s.id} /><button>Remove</button></form>
				</td>
			</tr>
		{/each}
	</tbody>
</table>

<style>
	.row { display: flex; gap: 0.5rem; align-items: center; margin-bottom: 1rem; }
	td.row { margin: 0; }
	td form { margin: 0; }
	.off { opacity: 0.5; }
	.err { color: #ff7070; cursor: help; }
</style>
