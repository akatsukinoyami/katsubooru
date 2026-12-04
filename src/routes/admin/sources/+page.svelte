<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import Modal from '#lib/components/Modal.svelte';

	let { data, form } = $props();
	type Src = (typeof data.sources)[number];
	const blank = { id: 0, kind: 'danbooru', name: '', baseUrl: 'https://danbooru.donmai.us', apiUser: '', enabled: true, hasKey: false } as Src;

	let editing = $state<Src | null>(null);
	let kind = $state('danbooru');
	const open = (s: Src) => ((editing = s), (kind = s.kind));

	// Close on success, keep the typed values on error (the default would clear the form).
	const submit: SubmitFunction = () => async ({ result, update }) => {
		if (result.type === 'success') editing = null;
		await update({ reset: false });
	};

	const field = 'grid gap-1 text-sm text-zinc-400';
	const check = 'flex items-center gap-2 text-sm';
</script>

<div class="mb-3 flex items-center gap-2">
	<a href="/admin" class="btn btn-ghost" aria-label="Back to admin"><Icon name="back" /></a>
	<h1 class="mb-0">Sources</h1>
	<span class="flex-1"></span>
	<button class="btn" onclick={() => open(blank)}><Icon name="add" />Add source</button>
</div>

<table class="tbl">
	<thead><tr><th>Name</th><th>Kind</th><th class="wide">Base URL</th><th>API key</th><th>Status</th><th></th></tr></thead>
	<tbody>
		{#each data.sources as s (s.id)}
			<tr class:opacity-50={!s.enabled}>
				<td data-label="Name">{s.name}</td>
				<td data-label="Kind">{s.kind}</td>
				<td class="wide" data-label="Base URL"><a href={s.baseUrl} target="_blank" rel="noreferrer">{s.baseUrl}</a></td>
				<td data-label="API key"><span class="tag" class:tag-off={!s.hasKey}>{s.hasKey ? 'set' : 'none'}</span></td>
				<td data-label="Status"><span class="tag" class:tag-off={!s.enabled}>{s.enabled ? 'on' : 'off'}</span></td>
				<td><button class="btn btn-ghost btn-sm" onclick={() => open(s)}><Icon name="edit" />Edit</button></td>
			</tr>
		{:else}
			<tr><td colspan="6" class="wide text-zinc-500">No sources yet.</td></tr>
		{/each}
	</tbody>
</table>

{#if editing}
	{@const s = editing}
	<Modal onClose={() => (editing = null)} label={s.id ? `Edit ${s.name}` : 'Add source'} box="w-[420px]">
		<form method="POST" action="?/save" use:enhance={submit} class="grid gap-2">
			<h2 class="text-zinc-100">{s.id ? s.name : 'Add source'}</h2>
			{#if form?.error}<p role="alert" class="text-sm text-red-400">{form.error}</p>{/if}
			<input type="hidden" name="id" value={s.id} />
			<label class={field}>Kind <select class="input" name="kind" bind:value={kind}>{#each data.kinds as k (k)}<option>{k}</option>{/each}</select></label>
			<label class={field}>Name <input class="input" name="name" value={s.name} /></label>
			<label class={field}>Base URL <input class="input" name="baseUrl" value={s.baseUrl} required /></label>
			<label class={field}>{data.userLabels[kind] ?? 'API user'} <input class="input" name="apiUser" value={s.apiUser ?? ''} autocomplete="off" /></label>
			<label class={field}>API key <input class="input" name="apiKey" type="password" autocomplete="off" placeholder={s.hasKey ? 'set (leave empty to keep)' : 'not set'} /></label>
			{#if s.hasKey}<label class={check}><input type="checkbox" name="clearKey" /> Remove key</label>{/if}
			<label class={check}><input type="checkbox" name="enabled" checked={s.enabled} /> Enabled</label>
			<div class="mt-1 flex justify-end">
				{#if s.id}<button class="btn btn-danger" formaction="?/remove"><Icon name="delete" />Remove</button>{/if}
				<span class="flex-1"></span>
				<button type="button" class="btn btn-ghost" onclick={() => (editing = null)}>Cancel</button>
				<button class="btn"><Icon name={s.id ? 'save' : 'add'} />{s.id ? 'Save' : 'Add'}</button>
			</div>
		</form>
	</Modal>
{/if}
