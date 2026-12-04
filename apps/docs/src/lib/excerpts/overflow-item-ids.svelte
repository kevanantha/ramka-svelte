<!-- @docs-excerpt-title +N tile in a curated grid -->
<!-- @docs-hide-start -->
<script lang="ts" module>
	import * as Lightbox from 'ramka-svelte/lightbox';

	declare const photos: { id: string }[];
</script>

<!-- @docs-hide-end -->
<script lang="ts">
	const shown = ['kitchen', 'pool', 'bedroom'];
	const hidden = photos.filter((photo) => !shown.includes(photo.id));
</script>

<Lightbox.Trigger itemId="kitchen">…</Lightbox.Trigger>
<Lightbox.Trigger itemId="pool">…</Lightbox.Trigger>
<Lightbox.Trigger
	itemId="bedroom"
	overflowItemIds={hidden.map((photo) => photo.id)}
	crossfade="both"
>
	… +{hidden.length}
</Lightbox.Trigger>
