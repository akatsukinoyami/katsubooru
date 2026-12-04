<script lang="ts">
	import { enhance } from '$app/forms';

	let { data, form } = $props();
	const blank = { id: 0, kind: 'danbooru', name: '', baseUrl: 'https://danbooru.donmai.us', apiUser: '', minIntervalMs: 1000, enabled: true, hasKey: false };
</script>

<h1>Sources</h1>
<p><a href="/admin">← Admin</a></p>
{#if form?.error}<p role="alert">{form.error}</p>{/if}

{#each [...data.sources, blank] as s (s.id)}
	<form method="POST" action="?/save" use:enhance class="source">
		<h2>{s.id ? s.name : 'Add source'}</h2>
		<input type="hidden" name="id" value={s.id} />
		<label>Kind <select name="kind" value={s.kind}>{#each data.kinds as k (k)}<option>{k}</option>{/each}</select></label>
		<label>Name <input name="name" value={s.name} /></label>
		<label>Base URL <input name="baseUrl" value={s.baseUrl} required /></label>
		<label>API user <input name="apiUser" value={s.apiUser ?? ''} autocomplete="off" /></label>
		<label>API key <input name="apiKey" type="password" autocomplete="off" placeholder={s.hasKey ? 'set (leave empty to keep)' : 'not set'} /></label>
		{#if s.hasKey}<label><input type="checkbox" name="clearKey" /> Remove key</label>{/if}
		<label>Min ms between requests <input name="minIntervalMs" type="number" min="200" value={s.minIntervalMs} /></label>
		<label><input type="checkbox" name="enabled" checked={s.enabled} /> Enabled</label>
		<div>
			<button>Save</button>
			{#if s.id}<button formaction="?/remove">Remove</button>{/if}
		</div>
	</form>
{/each}

<style>
	.source { display: grid; gap: 0.4rem; max-width: 420px; margin-bottom: 2rem; }
	label { display: grid; gap: 0.2rem; }
	label:has(input[type='checkbox']) { display: flex; align-items: center; gap: 0.4rem; }
	h2 { margin: 0; font-size: 1.1rem; }
</style>
