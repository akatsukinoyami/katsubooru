<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';

	let { data, form } = $props();
</script>

<div class="mb-3 flex items-center gap-2">
	<a href="/admin" class="btn btn-ghost" aria-label="Back to admin"><Icon name="back" /></a>
	<h1 class="mb-0">Maintenance</h1>
</div>
{#if form?.done}<p role="status" class="mb-3 text-sm text-green-400">{form.done}</p>{/if}

<form method="POST" use:enhance class="card grid max-w-3xl gap-1 text-sm">
	<p>Records with the file missing on disk: <b>{data.missing.length}</b> ({data.repairable.length} can be downloaded again).</p>
	<p>Records with no post (their source was removed): <b>{data.orphans.length}</b>.</p>
	<p>Waiting for the worker to download: <b>{data.queued}</b>.</p>
	{#if data.tagger}<p>Waiting for the tagger model: <b>{data.untagged}</b>. The model could not read: <b>{data.tagFailed}</b>.</p>{/if}
	<div class="mt-2 flex flex-col items-start gap-2">
		<button class="btn btn-danger" formaction="?/deleteOrphans" disabled={!data.orphans.length}><Icon name="delete" />Delete records without a post</button>
		<button class="btn btn-danger" formaction="?/deleteMissing" disabled={!data.missing.length}><Icon name="delete" />Delete records without a file</button>
		{#if data.tagger}<button class="btn" formaction="?/retagFailed" disabled={!data.tagFailed}><Icon name="autoTag" />Try unreadable files again</button>{/if}
		{#if data.tagger}<button class="btn" formaction="?/retag"><Icon name="autoTag" />Tag all again with the model</button>{/if}
		<button class="btn" formaction="?/queueRepair" disabled={!data.repairable.length}><Icon name="download" />Download missing files again</button>
	</div>
</form>
