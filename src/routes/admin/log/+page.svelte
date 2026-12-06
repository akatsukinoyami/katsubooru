<script lang="ts">
	import { t } from '#lib/t.ts';
	import Icon from '#lib/components/Icon.svelte';

	let { data } = $props();
	const dur = (ms: number) => { const m = Math.floor(ms / 60_000); return m < 1 ? `${Math.floor(ms / 1000)} s` : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
	const tab = (on: boolean) => `btn btn-sm ${on ? 'bg-zinc-800 text-zinc-100' : 'btn-ghost'}`;
</script>

<div class="mb-3 flex flex-wrap items-center gap-2">
	<a href="/admin" class="btn btn-ghost" title={t('Back to admin')} aria-label={t('Back to admin')}><Icon name="back" /></a>
	<h1 class="mb-0">{t('Worker log')}</h1>
	<span class="flex-1"></span>
	<a href="/admin/log" class={tab(!data.errors)} aria-current={!data.errors ? 'page' : undefined}>{t('All')}</a>
	<a href="/admin/log?errors" class={tab(data.errors)} aria-current={data.errors ? 'page' : undefined}>{t('Errors')}</a>
</div>
<h2>{t('Now')}</h2>
{#if !data.worker}
	<p role="alert" class="mb-4 text-sm text-red-400">{t('The worker does not answer: it is off or restarting.')}</p>
{:else}
	<p class="mb-1 text-sm text-zinc-400">{t('The worker answers. Running for {d}.', { d: dur(data.worker.upMs) })}</p>
	<!-- The status comes from another thread; a busy main thread does not take new work. Long = slow code or a hang. -->
	{#if data.worker.busyMs > 10_000}<p role="alert" class="mb-1 text-sm text-amber-400">{t('The worker is busy with one piece of work for {d} and does nothing else now. Minutes are a hang or very slow code.', { d: dur(data.worker.busyMs) })}</p>{/if}
	<ul class="mb-4 grid gap-1 font-mono text-xs text-zinc-300">
		{#each data.worker.loops as l (l.name)}
			<li><span class="text-zinc-500">{l.name}:</span> {l.doing} <span class="text-zinc-500">({dur(l.ms)})</span></li>
		{/each}
	</ul>
{/if}
<h2>{t('Log')}</h2>
<p class="mb-2 text-sm text-zinc-500">{t('Newest first, last 500 lines.')}</p>
{#if !data.lines.length}
	<p class="text-sm text-zinc-400">{t('Nothing yet.')}</p>
{:else}
	<ul class="grid gap-1 font-mono text-xs">
		{#each data.lines as l (l.id)}
			{@const [first, ...rest] = l.text.split('\n')}
			<li class="flex gap-2 {l.level === 'error' ? 'text-red-400' : 'text-zinc-300'}">
				<time class="shrink-0 text-zinc-500" datetime={l.at.toISOString()}>{l.at.toLocaleString('sv')}</time>
				{#if rest.length}
					<!-- Errors carry a stack trace: show it on demand. -->
					<details class="min-w-0"><summary class="cursor-pointer break-words">{first}</summary><pre class="whitespace-pre-wrap break-words text-zinc-500">{rest.join('\n')}</pre></details>
				{:else}
					<span class="min-w-0 break-words">{first}</span>
				{/if}
			</li>
		{/each}
	</ul>
{/if}
