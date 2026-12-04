<!-- Metadata only, like the original's layout.tsx. -->
<script lang="ts">
	import PageMeta from '#lib/components/docs/PageMeta.svelte';
	let { children } = $props();
</script>

<PageMeta
	title="Shared lightbox example"
	description="One lightbox for many galleries: a virtualized Svelte group chat where every photo, in any message, opens in a single shared morphing lightbox, built with ramka-svelte."
/>

{@render children()}
