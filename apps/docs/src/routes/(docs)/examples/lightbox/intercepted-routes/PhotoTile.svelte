<!--
  A grid tile: a Trigger that also shallow-navigates to the photo's URL. The
  click opens the viewer through the gesture path, so it morphs from the tile.
  A shallow navigation never scrolls, so the grid keeps its position.

  The original renders the Trigger as a Next.js Link, so modified clicks (new
  tab, new window) are left to the browser; ramka-svelte's Trigger is always a
  <button>, so the tile has no href to open elsewhere.
-->
<script lang="ts">
	import * as Lightbox from 'ramka-svelte/lightbox';
	import { goto } from '$app/navigation';
	import { triggerFocusClass } from '#lib/components/chrome.js';
	import { blurPlaceholderStyle, clearBlurPlaceholder } from '#lib/blur-placeholder.js';
	import { EXAMPLE_BASE_PATH, type InterceptedPhoto } from './photos';

	let { photo }: { photo: InterceptedPhoto } = $props();
</script>

<!-- scroll-my-12 gives scrollTriggerIntoView breathing room: `block: 'nearest'`
     would otherwise leave the tile flush with the viewport edge. -->
<Lightbox.Trigger
	itemId={photo.id}
	onclick={() => void goto(`${EXAMPLE_BASE_PATH}/photos/${photo.id}`, { shallow: true })}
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
