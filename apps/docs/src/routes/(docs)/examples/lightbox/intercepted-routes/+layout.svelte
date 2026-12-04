<!--
  The viewer lives here, around the grid and the standalone photo page, so the
  grid's tiles can be its Triggers and the close can morph back onto them.
  The URL's shallow target only tells it which photo to show (PhotoViewer).
-->
<script lang="ts">
	import PhotoViewer from './PhotoViewer.svelte';

	let { children } = $props();
</script>

<PhotoViewer>
	{@render children()}
</PhotoViewer>
