<script lang="ts">
	import { t } from '#lib/t.ts';
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';

	let { data, form } = $props();
</script>

<div class="mb-3 flex items-center gap-2">
	<a href="/admin" class="btn btn-ghost" title={t('Back to admin')} aria-label={t('Back to admin')}><Icon name="back" /></a>
	<h1 class="mb-0">{t('Maintenance')}</h1>
</div>
{#if form?.done}<p role="status" class="mb-3 text-sm text-green-400">{t(form.done, form.vars)}</p>{/if}

<form method="POST" use:enhance class="card grid max-w-3xl gap-1 text-sm">
	{#await data.files}
		<p class="text-zinc-400">{t('Checking the files on disk…')}</p>
	{:then f}
		<p>{t('Records with the file missing on disk:')} <b>{f.missing.length}</b> {t('(can be downloaded again: {n})', { n: f.repairable.length })}</p>
		<p>{t('Records with no post (their source was removed):')} <b>{f.orphans.length}</b></p>
	{/await}
	<p>{t('Waiting for the worker to download:')} <b>{data.queued}</b></p>
	{#if data.tagger}<p>{t('Waiting for the tagger model:')} <b>{data.untagged}</b>. {t('The model could not read:')} <b>{data.tagFailed}</b></p>{/if}
	<div class="mt-2 flex flex-col items-start gap-2">
		{#await data.files then f}
			<button class="btn btn-danger" formaction="?/deleteOrphans" disabled={!f.orphans.length}><Icon name="delete" />{t('Delete records without a post')}</button>
			<button class="btn btn-danger" formaction="?/deleteMissing" disabled={!f.missing.length}><Icon name="delete" />{t('Delete records without a file')}</button>
		{/await}
		{#if data.tagger}<button class="btn" formaction="?/retagFailed" disabled={!data.tagFailed}><Icon name="autoTag" />{t('Try unreadable files again')}</button>{/if}
		{#if data.tagger}<button class="btn" formaction="?/retag"><Icon name="autoTag" />{t('Tag all again with the model')}</button>{/if}
		{#await data.files then f}
			<button class="btn" formaction="?/queueRepair" disabled={!f.repairable.length}><Icon name="download" />{t('Download missing files again')}</button>
		{/await}
	</div>
</form>
