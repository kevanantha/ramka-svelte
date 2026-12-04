<!-- @docs-excerpt-title Virtualized grid + reveal -->
<script lang="ts">
	import * as Lightbox from 'ramka-svelte/lightbox';
	// @docs-hide-start
	let {
		virtualizer,
		rowOf
	}: {
		virtualizer: { scrollToIndex: (index: number, options?: { align: 'center' }) => void };
		rowOf: (itemId: string) => number;
	} = $props();
	// @docs-hide-end

	const reveal = ({ itemId }: { itemId: string }) =>
		virtualizer.scrollToIndex(rowOf(itemId), { align: 'center' });
</script>

<Lightbox.Root
	scrollTriggerIntoView={[
		// When the tile isn't mounted, scroll your virtualizer to its row instead.
		{ type: 'onChange', behavior: 'instant', reveal },
		{ type: 'onOpenComplete', behavior: 'instant', reveal },
		{ type: 'onClose', behavior: 'instant', reveal }
	]}
>
	<!-- virtualized grid of Triggers + the viewer -->
</Lightbox.Root>
