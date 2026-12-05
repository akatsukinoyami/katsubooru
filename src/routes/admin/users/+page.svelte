<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';

	let { data, form } = $props();
	// Id of the user whose new-password field is open.
	let pwFor = $state<number | null>(null);
</script>

<div class="mb-3 flex items-center gap-2">
	<a href="/admin" class="btn btn-ghost" title="Back to admin" aria-label="Back to admin"><Icon name="back" /></a>
	<h1 class="mb-0">Users</h1>
</div>
{#if form?.error}<p role="alert" class="mb-3 text-sm text-red-400">{form.error}</p>{/if}
{#if form?.done}<p role="status" class="mb-3 text-sm text-green-400">{form.done}</p>{/if}

<form method="POST" action="?/add" use:enhance class="mb-4 flex max-w-3xl flex-wrap items-center gap-2">
	<input class="input w-40" name="name" value={form?.name ?? ''} placeholder="Name" aria-label="Name" autocomplete="off" required />
	<input class="input w-48" name="password" type="password" placeholder="Password (8+)" aria-label="Password" autocomplete="new-password" minlength="8" required />
	<select class="input w-28" name="role" aria-label="Role">{#each data.roles as r (r)}<option>{r}</option>{/each}</select>
	<button class="btn" title="Add user" aria-label="Add user"><Icon name="add" />Add</button>
</form>
<p class="mb-3 text-sm text-zinc-400">user = sees all ratings. admin = admin pages too, can manage users. owner = can also manage admins.</p>

<table class="tbl">
	<thead><tr><th>Name</th><th>Role</th><th>Since</th><th></th></tr></thead>
	<tbody>
		{#each data.users as u (u.id)}
			{@const me = u.id === data.me}
			<tr>
				<td data-label="Name">{u.name}{me ? ' (you)' : ''}</td>
				<td data-label="Role">
					{#if !u.editable}{u.role}{:else}
						<form method="POST" action="?/role" use:enhance class="flex items-center gap-1">
							<input type="hidden" name="id" value={u.id} />
							<select class="input input-sm w-24" name="role" value={u.role} aria-label="Role of {u.name}">{#each data.roles as r (r)}<option>{r}</option>{/each}</select>
							<button class="btn btn-ghost btn-sm" title="Save role" aria-label="Save role of {u.name}"><Icon name="save" /></button>
						</form>
					{/if}
				</td>
				<td data-label="Since">{u.createdAt.toLocaleDateString()}</td>
				<!-- Buttons cell: on a phone the buttons share the card width (app.css). -->
				<td>
					{#if !u.editable}{#if me}<a href="/settings" class="btn btn-ghost btn-sm" title="Change your password" aria-label="Change your password"><Icon name="key" /></a>{/if}
					{:else if pwFor === u.id}
						<form method="POST" action="?/password" use:enhance={() => async ({ result, update }) => { if (result.type === 'success') pwFor = null; await update(); }} class="flex items-center gap-1">
							<input type="hidden" name="id" value={u.id} />
							<!-- svelte-ignore a11y_autofocus -->
							<input class="input input-sm min-w-0 flex-1 md:w-40 md:flex-none" name="password" type="password" placeholder="New password" aria-label="New password for {u.name}" autocomplete="new-password" minlength="8" required autofocus />
							<button class="btn btn-sm w-auto!" title="Set password" aria-label="Set password of {u.name}"><Icon name="save" /></button>
							<button type="button" class="btn btn-ghost btn-sm w-auto!" onclick={() => (pwFor = null)} title="Cancel" aria-label="Cancel"><Icon name="close" /></button>
						</form>
					{:else}
						<button class="btn btn-ghost btn-sm" onclick={() => (pwFor = u.id)} title="New password" aria-label="New password for {u.name}"><Icon name="key" /></button>
						<form method="POST" action="?/remove" class="inline-block" use:enhance={({ cancel }) => { if (!confirm(`Delete ${u.name}?`)) cancel(); }}>
							<input type="hidden" name="id" value={u.id} />
							<button class="btn btn-ghost btn-sm" title="Delete user" aria-label="Delete {u.name}"><Icon name="delete" /></button>
						</form>
					{/if}
				</td>
			</tr>
		{/each}
	</tbody>
</table>
