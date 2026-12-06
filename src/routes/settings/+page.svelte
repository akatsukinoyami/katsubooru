<script lang="ts">
	import { t } from '#lib/t.ts';
	// User settings. Without an account they are stored in cookies on this browser.
	import TagInput from '#lib/components/TagInput.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { enhance } from '$app/forms';
	import { FRAMES, FRAME_MODES } from '#lib/frames.ts';
	import { LANGS } from '#lib/i18n.ts';

	let { data, form } = $props();
	let blacklist = $derived(data.blacklist);
	let frame = $derived(data.frame);
	const modeLabel = $derived({ off: t('Off'), rating: t('Rating'), type: t('Type') });
</script>

<form method="POST" action="?/save" use:enhance={() => ({ update }) => update({ reset: false })} class="card mx-auto mt-12 grid max-w-xl gap-3">
	<h1 class="mb-0">{t('Settings')}</h1>
	<p class="text-sm text-zinc-400">
		{t('Blacklist: images with any of these tags are hidden from search. Separate tags with spaces.')}
		{data.user ? t('It is saved in your account.') : t('It is saved in this browser only.')}
	</p>
	<div class="flex"><TagInput bind:value={blacklist} name="blacklist" label={t('Blacklisted tags')} placeholder="tag1 tag2" /></div>
	<fieldset class="grid gap-2">
		<legend class="mb-1 text-sm text-zinc-400">{t('Thumbnail border in search shows:')}</legend>
		<div class="flex flex-wrap gap-4">
			{#each FRAME_MODES as m (m)}
				<label class="flex cursor-pointer items-center gap-1.5"><input type="radio" name="frame" value={m} bind:group={frame} />{modeLabel[m]}</label>
			{/each}
		</div>
		{#if frame !== 'off'}
			<ul class="flex flex-wrap gap-3 text-sm" aria-label={t('Border colours')}>
				{#each FRAMES[frame] as f (f.key)}
					<li class="flex items-center gap-1.5">
						<span class="inline-block size-4 rounded-sm border-2 bg-zinc-900 {f.cls === 'border-transparent' ? 'border-zinc-700 border-dashed' : f.cls}"></span>
						{t(f.label)}{f.cls === 'border-transparent' ? ` ${t('(no border)')}` : ''}
					</li>
				{/each}
			</ul>
		{/if}
	</fieldset>
	<fieldset class="flex flex-wrap gap-4">
		<legend class="mb-1 text-sm text-zinc-400">{t('Translation notes on a picture:')}</legend>
		<label class="flex cursor-pointer items-center gap-1.5"><input type="radio" name="notes" value="hover" checked={data.notes === 'hover'} />{t('Text on hover')}</label>
		<label class="flex cursor-pointer items-center gap-1.5"><input type="radio" name="notes" value="inline" checked={data.notes === 'inline'} />{t('Text over the picture')}</label>
	</fieldset>
	<label class="grid gap-1 text-sm text-zinc-400">{t('Language')}
		<select class="input" name="lang" value={data.lang}>{#each Object.entries(LANGS) as [code, name] (code)}<option value={code}>{name}</option>{/each}</select>
	</label>
	<div class="flex items-center justify-end gap-3">
		{#if form?.saved}<span role="status" class="text-sm text-green-400">{t('Saved.')}</span>{/if}
		<button class="btn"><Icon name="save" />{t('Save')}</button>
	</div>
</form>

{#if data.user}
	<form method="POST" action="?/password" use:enhance class="card mx-auto mt-6 grid max-w-xl gap-3">
		<h2 class="mb-0">{t('Password')}</h2>
		<input type="text" name="username" value={data.user} autocomplete="username" hidden />
		<label class="grid gap-1 text-sm text-zinc-400">{t('Current password')} <input class="input" type="password" name="current" autocomplete="current-password" required /></label>
		<label class="grid gap-1 text-sm text-zinc-400">{t('New password')} <input class="input" type="password" name="new" autocomplete="new-password" minlength="8" required /></label>
		<div class="flex items-center justify-end gap-3">
			{#if form?.pwError}<span role="alert" class="text-sm text-red-400">{t(form.pwError)}</span>{/if}
			{#if form?.pwSaved}<span role="status" class="text-sm text-green-400">{t('Password changed. Other browsers are logged out.')}</span>{/if}
			<button class="btn"><Icon name="save" />{t('Change password')}</button>
		</div>
	</form>
{/if}
