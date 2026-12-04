<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import TagInput from '#lib/components/TagInput.svelte';

	let { data, form } = $props();
</script>

<div class="mb-3 flex items-center gap-2">
	<a href="/admin" class="btn btn-ghost" aria-label="Back to admin"><Icon name="back" /></a>
	<h1 class="mb-0">Tags</h1>
</div>

<h2>Aliases</h2>
<p class="mb-2 max-w-3xl text-sm text-zinc-400">
	Two names of one thing, e.g. <code>cat_ears</code> and <code>nekomimi</code>. Both tags stay.
	Search and the blacklist find either name. A subscription asks each site for the name that site uses.
</p>
<form method="POST" action="?/add" use:enhance class="mb-3 flex max-w-3xl flex-wrap items-center gap-2">
	<div class="min-w-48 flex-1"><TagInput name="name" label="Other name" placeholder="cat_ears" /></div>
	<span class="text-sm text-zinc-400">=</span>
	<div class="min-w-48 flex-1"><TagInput name="target" label="Main name" placeholder="nekomimi" /></div>
	<button class="btn"><Icon name="add" />Add</button>
</form>
{#if form?.error}<p role="alert" class="mb-3 text-sm text-red-400">{form.error}</p>{/if}

<table class="tbl">
	<thead><tr><th>Other name</th><th class="wide">Main name</th><th></th></tr></thead>
	<tbody>
		{#each data.aliases as a (a.name)}
			<tr>
				<td data-label="Other name"><a href="/?q={encodeURIComponent(a.name)}">{a.name}</a></td>
				<td class="wide" data-label="Main name"><a href="/?q={encodeURIComponent(a.target)}">{a.target}</a></td>
				<td>
					<form method="POST" action="?/remove" use:enhance>
						<input type="hidden" name="name" value={a.name} />
						<button class="btn btn-danger btn-sm"><Icon name="delete" />Remove</button>
					</form>
				</td>
			</tr>
		{:else}
			<tr><td colspan="3"><em class="text-zinc-500">No aliases yet.</em></td></tr>
		{/each}
	</tbody>
</table>
