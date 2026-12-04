<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';

	let { data, form } = $props();
	const blank = { id: 0, kind: 'danbooru', name: '', baseUrl: 'https://danbooru.donmai.us', apiUser: '', enabled: true, hasKey: false };
	const field = 'grid gap-1 text-sm text-zinc-400';
	const check = 'flex items-center gap-2 text-sm';
</script>

<div class="mb-3 flex items-center gap-2">
	<a href="/admin" class="btn btn-ghost" aria-label="Back to admin"><Icon name="back" /></a>
	<h1 class="mb-0">Sources</h1>
</div>
{#if form?.error}<p role="alert" class="mb-3 text-sm text-red-400">{form.error}</p>{/if}

<div class="grid grid-cols-[repeat(auto-fill,minmax(320px,420px))] gap-3">
	{#each [...data.sources, blank] as s (s.id)}
		<form method="POST" action="?/save" use:enhance class="card grid gap-2">
			<h2 class="text-zinc-100">{s.id ? s.name : 'Add source'}</h2>
			<input type="hidden" name="id" value={s.id} />
			<label class={field}>Kind <select class="input" name="kind" value={s.kind}>{#each data.kinds as k (k)}<option>{k}</option>{/each}</select></label>
			<label class={field}>Name <input class="input" name="name" value={s.name} /></label>
			<label class={field}>Base URL <input class="input" name="baseUrl" value={s.baseUrl} required /></label>
			<label class={field}>{data.userLabels[s.kind] ?? 'API user'} <input class="input" name="apiUser" value={s.apiUser ?? ''} autocomplete="off" /></label>
			<label class={field}>API key <input class="input" name="apiKey" type="password" autocomplete="off" placeholder={s.hasKey ? 'set (leave empty to keep)' : 'not set'} /></label>
			{#if s.hasKey}<label class={check}><input type="checkbox" name="clearKey" /> Remove key</label>{/if}
			<label class={check}><input type="checkbox" name="enabled" checked={s.enabled} /> Enabled</label>
			<div class="flex justify-end">
				{#if s.id}<button class="btn btn-danger" formaction="?/remove"><Icon name="delete" />Remove</button>{/if}
				<button class="btn"><Icon name={s.id ? 'save' : 'add'} />{s.id ? 'Save' : 'Add'}</button>
			</div>
		</form>
	{/each}
</div>
