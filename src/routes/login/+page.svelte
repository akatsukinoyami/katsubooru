<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	let { form } = $props();
</script>

<form method="POST" class="card mx-auto mt-12 grid max-w-xs gap-3">
	<h1 class="mb-0">Log in</h1>
	<label class="grid gap-1 text-sm text-zinc-400">Password
		<input class="input" type="password" name="password" autocomplete="current-password" required />
	</label>
	{#if form?.wrong}<p role="alert" class="text-sm text-red-400">Wrong password.</p>{/if}
	<button class="btn justify-self-end"><Icon name="login" />Log in</button>
</form>
