<!--
  A grid tile: a Trigger rendered as the photo's link. A plain click opens the
  viewer through the gesture path, so it morphs from the tile, and
  shallow-navigates to the photo URL (a shallow navigation never scrolls, so the
  grid keeps its position). A modified click (new tab, new window) is left to
  the browser alone and opens the standalone photo page there.
-->
<script lang="ts">
	import * as Lightbox from 'ramka-svelte/lightbox';
	import { goto } from '$app/navigation';
	import { triggerFocusClass } from '#lib/components/chrome.js';
	import { blurPlaceholderStyle, clearBlurPlaceholder } from '#lib/blur-placeholder.js';
	import { EXAMPLE_BASE_PATH, type InterceptedPhoto } from './photos';

	let { photo }: { photo: InterceptedPhoto } = $props();
	const url = $derived(`${EXAMPLE_BASE_PATH}/photos/${photo.id}`);
</script>

<!-- scroll-my-12 gives scrollTriggerIntoView breathing room: `block: 'nearest'`
     would otherwise leave the tile flush with the viewport edge. -->
<Lightbox.Trigger
	itemId={photo.id}
	href={url}
	onclick={(event) => {
		// Prevented means the Trigger took the click and is opening the viewer.
		if (event.defaultPrevented) void goto(url, { shallow: true });
	}}
	class="block scroll-my-12 overflow-hidden rounded-xl border-none bg-transparent p-0 {triggerFocusClass}"
>
	{#snippet children({ image })}
		<img
			{@attach image}
			{@attach clearBlurPlaceholder}
			src={photo.thumb}
			alt={photo.alt}
			width={photo.width}
			height={photo.height}
			loading="lazy"
			decoding="async"
			style={blurPlaceholderStyle(photo)}
			class="block aspect-square h-auto w-full rounded-xl bg-neutral-100 object-cover transition duration-200 hover:opacity-90 dark:bg-neutral-800"
		/>
	{/snippet}
</Lightbox.Trigger>
