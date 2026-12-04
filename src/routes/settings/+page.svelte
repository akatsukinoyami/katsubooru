<script lang="ts">
	// User settings. Works without an account: stored in a cookie on this browser.
	import TagInput from '#lib/components/TagInput.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { enhance } from '$app/forms';

	let { data, form } = $props();
	let blacklist = $derived(data.blacklist);
</script>

<form method="POST" use:enhance={() => ({ update }) => update({ reset: false })} class="card mx-auto mt-12 grid max-w-xl gap-3">
	<h1 class="mb-0">Settings</h1>
	<p class="text-sm text-zinc-400">
		Blacklist: images with any of these tags are hidden from search. Separate tags with spaces.
		It is saved in this browser only.
	</p>
	<div class="flex"><TagInput bind:value={blacklist} name="blacklist" label="Blacklisted tags" placeholder="tag1 tag2" /></div>
	<div class="flex items-center justify-end gap-3">
		{#if form?.saved}<span role="status" class="text-sm text-green-400">Saved.</span>{/if}
		<button class="btn"><Icon name="save" />Save</button>
	</div>
</form>
