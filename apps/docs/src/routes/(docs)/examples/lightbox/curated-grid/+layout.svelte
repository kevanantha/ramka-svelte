<!-- Metadata only, like the original's layout.tsx. -->
<script lang="ts">
	import PageMeta from '#lib/components/docs/PageMeta.svelte';
	let { children } = $props();
</script>

<PageMeta
	title="Curated grid example"
	description={'A vacation-rental cover grid that shows five picks from a 21-photo tour: photos without a tile close onto the "Show all photos" tile, built with ramka-svelte.'}
/>

{@render children()}
