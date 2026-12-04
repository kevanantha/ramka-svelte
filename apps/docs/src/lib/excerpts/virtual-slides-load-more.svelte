<!-- @docs-excerpt-title Load more while open -->
<script lang="ts">
	import * as Lightbox from 'ramka-svelte/lightbox';
	// @docs-hide-start
	let {
		photos,
		loadMore
	}: {
		/** Your photos so far, in state. */
		photos: { id: string }[];
		/** Fetches the next page and appends it to `photos`. Does nothing while a fetch is in flight. */
		loadMore: () => void;
	} = $props();
	// @docs-hide-end
</script>

<Lightbox.Root
	itemIds={photos.map((photo) => photo.id)}
	onValueChange={(_itemId, { index }) => {
		// 15 photos from the end? Get the next page.
		if (index >= photos.length - 15) loadMore();
	}}
>
	<!-- grid + viewer with Lightbox.VirtualSlides -->
</Lightbox.Root>
