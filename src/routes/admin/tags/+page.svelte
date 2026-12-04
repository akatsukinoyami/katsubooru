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

<h2>Merge tags</h2>
<p class="mb-2 max-w-3xl text-sm text-zinc-400">
	All posts of the first tag move to the second. The first tag is deleted. Each site that used the first name
	gets an alias: new posts from it get the second tag, and subscriptions ask that site for the old name.
</p>
<form method="POST" action="?/merge" use:enhance class="mb-3 flex max-w-3xl flex-wrap items-center gap-2">
	<div class="min-w-48 flex-1"><TagInput name="from" label="Tag to merge" placeholder="cat_ears" /></div>
	<Icon name="next" />
	<div class="min-w-48 flex-1"><TagInput name="into" label="Merge into" placeholder="neko_ears" /></div>
	<button class="btn"><Icon name="merge" />Merge</button>
</form>
{#if form?.error}<p role="alert" class="mb-3 text-sm text-red-400">{form.error}</p>{/if}
{#if form?.done}<p role="status" class="mb-3 text-sm text-green-400">{form.done}</p>{/if}

<h2>Aliases</h2>
<table class="tbl">
	<thead><tr><th>Site</th><th>Name on the site</th><th class="wide">Our tag</th><th></th></tr></thead>
	<tbody>
		{#each data.aliases as a (a.sourceId + a.name)}
			<tr>
				<td data-label="Site">{a.source}</td>
				<td data-label="Site name">{a.name}</td>
				<td class="wide" data-label="Our tag"><a href="/?q={encodeURIComponent(a.tag)}">{a.tag}</a></td>
				<td>
					<form method="POST" action="?/removeAlias" use:enhance>
						<input type="hidden" name="source" value={a.sourceId} /><input type="hidden" name="name" value={a.name} />
						<button class="btn btn-danger btn-sm" title="New posts with this name get their own tag again. Posts merged before stay."><Icon name="delete" />Remove</button>
					</form>
				</td>
			</tr>
		{:else}
			<tr><td colspan="4"><em class="text-zinc-500">No aliases yet.</em></td></tr>
		{/each}
	</tbody>
</table>
