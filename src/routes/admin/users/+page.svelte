<script lang="ts">
	import { t } from '#lib/t.ts';
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';

	let { data, form } = $props();
	// Id of the user whose new-password field is open.
	let pwFor = $state<number | null>(null);
</script>

<div class="mb-3 flex items-center gap-2">
	<a href="/admin" class="btn btn-ghost" title={t('Back to admin')} aria-label={t('Back to admin')}><Icon name="back" /></a>
	<h1 class="mb-0">{t('Users')}</h1>
</div>
{#if form?.error}<p role="alert" class="mb-3 text-sm text-red-400">{t(form.error, form.vars)}</p>{/if}
{#if form?.done}<p role="status" class="mb-3 text-sm text-green-400">{t(form.done, form.vars)}</p>{/if}

<form method="POST" action="?/add" use:enhance class="mb-4 flex max-w-3xl flex-wrap items-center gap-2">
	<input class="input w-40" name="name" value={form?.name ?? ''} placeholder={t('Name')} aria-label={t('Name')} autocomplete="off" required />
	<input class="input w-48" name="password" type="password" placeholder={t('Password (8+)')} aria-label={t('Password')} autocomplete="new-password" minlength="8" required />
	<select class="input w-28" name="role" aria-label={t('Role')}>{#each data.roles as r (r)}<option>{r}</option>{/each}</select>
	<button class="btn" title={t('Add user')} aria-label={t('Add user')}><Icon name="add" />{t('Add')}</button>
</form>
<p class="mb-3 text-sm text-zinc-400">{t('user = sees all ratings. admin = admin pages too, can manage users. owner = can also manage admins.')}</p>

<table class="tbl">
	<thead><tr><th>{t('Name')}</th><th>{t('Role')}</th><th>{t('Since')}</th><th></th></tr></thead>
	<tbody>
		{#each data.users as u (u.id)}
			{@const me = u.id === data.me}
			<tr>
				<td data-label={t('Name')}>{u.name}{me ? ` ${t('(you)')}` : ''}</td>
				<td data-label={t('Role')}>
					{#if !u.editable}{u.role}{:else}
						<form method="POST" action="?/role" use:enhance class="flex items-center gap-1">
							<input type="hidden" name="id" value={u.id} />
							<select class="input input-sm w-24" name="role" value={u.role} aria-label={t('Role of {name}', { name: u.name })}>{#each data.roles as r (r)}<option>{r}</option>{/each}</select>
							<button class="btn btn-ghost btn-sm" title={t('Save role')} aria-label={t('Save role of {name}', { name: u.name })}><Icon name="save" /></button>
						</form>
					{/if}
				</td>
				<td data-label={t('Since')}>{u.createdAt.toLocaleDateString()}</td>
				<!-- Buttons cell: on a phone the buttons share the card width (app.css). -->
				<td>
					{#if !u.editable}{#if me}<a href="/settings" class="btn btn-ghost btn-sm" title={t('Change your password')} aria-label={t('Change your password')}><Icon name="key" /></a>{/if}
					{:else if pwFor === u.id}
						<form method="POST" action="?/password" use:enhance={() => async ({ result, update }) => { if (result.type === 'success') pwFor = null; await update(); }} class="flex items-center gap-1">
							<input type="hidden" name="id" value={u.id} />
							<!-- svelte-ignore a11y_autofocus -->
							<input class="input input-sm min-w-0 flex-1 md:w-40 md:flex-none" name="password" type="password" placeholder={t('New password')} aria-label={t('New password for {name}', { name: u.name })} autocomplete="new-password" minlength="8" required autofocus />
							<button class="btn btn-sm w-auto!" title={t('Set password')} aria-label={t('Set password of {name}', { name: u.name })}><Icon name="save" /></button>
							<button type="button" class="btn btn-ghost btn-sm w-auto!" onclick={() => (pwFor = null)} title={t('Cancel')} aria-label={t('Cancel')}><Icon name="close" /></button>
						</form>
					{:else}
						<button class="btn btn-ghost btn-sm" onclick={() => (pwFor = u.id)} title={t('New password')} aria-label={t('New password for {name}', { name: u.name })}><Icon name="key" /></button>
						<form method="POST" action="?/remove" class="inline-block" use:enhance={({ cancel }) => { if (!confirm(t('Delete {name}?', { name: u.name }))) cancel(); }}>
							<input type="hidden" name="id" value={u.id} />
							<button class="btn btn-ghost btn-sm" title={t('Delete user')} aria-label={t('Delete {name}', { name: u.name })}><Icon name="delete" /></button>
						</form>
					{/if}
				</td>
			</tr>
		{/each}
	</tbody>
</table>
