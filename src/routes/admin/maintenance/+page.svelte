<script lang="ts">
	import { enhance } from '$app/forms';

	let { data, form } = $props();
</script>

<h1>Maintenance</h1>
<p><a href="/admin">← Admin</a></p>
{#if form?.done}<p role="status">{form.done}</p>{/if}

<form method="POST" use:enhance>
	<p>Records with the file missing on disk: <b>{data.missing.length}</b> ({data.repairable.length} can be downloaded again).</p>
	<p>Records with no post (their source was removed): <b>{data.orphans.length}</b>.</p>
	<p>Waiting for the worker to download: <b>{data.queued}</b>.</p>
	<button formaction="?/queueRepair" disabled={!data.repairable.length}>Download missing files again</button>
	<button formaction="?/deleteMissing" disabled={!data.missing.length}>Delete records without a file</button>
	<button formaction="?/deleteOrphans" disabled={!data.orphans.length}>Delete records without a post</button>
</form>
