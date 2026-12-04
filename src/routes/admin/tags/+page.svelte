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

{#if data.suggestions.length}
	<h2>Suggestions</h2>
	<p class="mb-2 max-w-3xl text-sm text-zinc-400">
		Tags that two sites put on the same pictures, each site with its own name. The tag with fewer pictures becomes the other name.
	</p>
	<table class="tbl mb-4">
		<thead><tr><th>Pictures</th><th class="wide">Names</th><th>Shared</th><th></th></tr></thead>
		<tbody>
			{#each data.suggestions as s (s.a + ' ' + s.b)}
				{@const [name, target] = s.aCount <= s.bCount ? [s.a, s.b] : [s.b, s.a]}
				<tr>
					<td data-label="Pictures"><div class="flex gap-1">
						{#each s.samples as id (id)}<a href="/media/{id}"><img src="/thumb/{id}" alt="" class="size-12 rounded object-cover" /></a>{/each}
					</div></td>
					<td class="wide" data-label="Names">
						<a href="/?q={encodeURIComponent(name)}">{name}</a> <span class="text-zinc-500">({Math.min(s.aCount, s.bCount)})</span>
						= <a href="/?q={encodeURIComponent(target)}">{target}</a> <span class="text-zinc-500">({Math.max(s.aCount, s.bCount)})</span>
					</td>
					<td data-label="Shared">{s.shared}</td>
					<td>
						<form method="POST" use:enhance class="flex">
							<input type="hidden" name="name" value={name} /><input type="hidden" name="target" value={target} />
							<button class="btn btn-sm" formaction="?/add"><Icon name="add" />Make alias</button>
							<button class="btn btn-ghost btn-sm" formaction="?/reject" title="This pair is not shown again">Reject</button>
						</form>
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/if}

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
