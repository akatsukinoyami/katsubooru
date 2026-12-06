<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	let { data, form } = $props();
	const field = 'grid gap-1 text-sm text-zinc-400';
</script>

<form method="POST" action={data.setup ? '?/setup' : '?/login'} class="card mx-auto mt-12 grid max-w-xs gap-3">
	<h1 class="mb-0">{data.setup ? 'Make the owner account' : 'Log in'}</h1>
	{#if data.setup}<p class="text-sm text-zinc-400">There is no account yet. This one will be the owner: the admin who can also make admins.</p>{/if}
	{#if data.setup && !data.needKey}<p role="alert" class="text-sm text-red-400">Set ADMIN_PASSWORD in .env and restart first.</p>{/if}
	<label class={field}>Name
		<input class="input" name="name" value={form?.name ?? ''} autocomplete="username" required />
	</label>
	<label class={field}>Password
		<input class="input" type="password" name="password" autocomplete={data.setup ? 'new-password' : 'current-password'} required />
	</label>
	{#if data.setup && data.needKey}
		<label class={field}>ADMIN_PASSWORD from .env
			<input class="input" type="password" name="key" autocomplete="off" required />
		</label>
	{/if}
	{#if form?.error}<p role="alert" class="text-sm text-red-400">{form.error}</p>{/if}
	<button class="btn justify-self-end"><Icon name="login" />{data.setup ? 'Make account' : 'Log in'}</button>
</form>
