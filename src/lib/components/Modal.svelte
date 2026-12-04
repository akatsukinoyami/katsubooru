<script lang="ts">
	// Copied from PerlicaGovernor. Added: Escape closes, dialog role and label.
	import type { Snippet } from 'svelte';
	// `box` overrides the default size classes (e.g. "w-[900px] h-[80vh]").
	let { onClose, children, label, box = 'w-[560px]' }: { onClose: () => void; children: Snippet; label: string; box?: string } = $props();

	function backdrop(e: MouseEvent) {
		if (e.target === e.currentTarget) onClose();
	}
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onClose()} />

<div class="fixed inset-0 z-30 grid place-items-center bg-black/60" onclick={backdrop} role="presentation">
	<div class="card max-h-[90vh] max-w-[92vw] overflow-y-auto {box}" role="dialog" aria-modal="true" aria-label={label}>
		{@render children()}
	</div>
</div>
