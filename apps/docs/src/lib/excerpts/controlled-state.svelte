<!-- @docs-excerpt-title Controlled open + value -->
<script lang="ts">
	import * as Lightbox from 'ramka-svelte/lightbox';

	let open = $state(false);
	// The active Item's `itemId`.
	let value = $state<string>();
</script>

<Lightbox.Root bind:open bind:value>
	<!-- triggers + content -->
</Lightbox.Root>
