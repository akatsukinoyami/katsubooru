<script lang="ts">
	import { t } from '#lib/t.ts';
	import Icon from '#lib/components/Icon.svelte';

	let { data } = $props();
	const tab = (on: boolean) => `btn btn-sm ${on ? 'bg-zinc-800 text-zinc-100' : 'btn-ghost'}`;
</script>

<div class="mb-3 flex flex-wrap items-center gap-2">
	<a href="/admin" class="btn btn-ghost" title={t('Back to admin')} aria-label={t('Back to admin')}><Icon name="back" /></a>
	<h1 class="mb-0">{t('Worker log')}</h1>
	<span class="flex-1"></span>
	<a href="/admin/log" class={tab(!data.errors)} aria-current={!data.errors ? 'page' : undefined}>{t('All')}</a>
	<a href="/admin/log?errors" class={tab(data.errors)} aria-current={data.errors ? 'page' : undefined}>{t('Errors')}</a>
</div>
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
