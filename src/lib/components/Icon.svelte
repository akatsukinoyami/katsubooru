<script lang="ts">
	// Renders an icon from the dictionary in #lib/icons.ts.
	import { ICONS, type IconName } from '#lib/icons.ts';
	let { name, size = 16 }: { name: IconName; size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" class="shrink-0" aria-hidden="true">
	<path d={ICONS[name]} />
</svg>
