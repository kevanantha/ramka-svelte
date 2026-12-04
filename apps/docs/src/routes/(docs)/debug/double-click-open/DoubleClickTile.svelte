<!--
  Accessible double-click-to-open tile:

  - Preview: double-click opens via `handle.open(photo.id)` (pointer convenience).
    `handle.open(itemId)` resolves this Trigger as the item's opener, so the
    morph and focus return work for the double-click path too.
  - `Lightbox.Trigger`: explicit single-pointer control (WCAG 2.5.1) with
    native button semantics, keyboard (Enter/Space), and focus return.
  - The trigger's `morph` targets the preview; the library-injected
    `data-morph-target` hide covers it during morphs; `image` keeps
    placeholder bridging.
-->
<script lang="ts">
	import * as Lightbox from 'ramka-svelte/lightbox';
	import { triggerFocusClass } from '#lib/components/chrome.js';

	let {
		handle,
		photo
	}: {
		handle: Lightbox.LightboxHandle;
		/** `id` is the Item's `itemId`. */
		photo: { id: string; thumb: string; alt: string };
	} = $props();

	let preview = $state<HTMLDivElement | null>(null);

	const previewId = $derived(`${photo.id}-preview`);
	const hintId = $derived(`${photo.id}-hint`);
</script>

<figure class="flex flex-col gap-2">
	<div
		bind:this={preview}
		id={previewId}
		role="group"
		aria-labelledby="{previewId}-label {hintId}"
		class="relative overflow-hidden rounded-2xl bg-neutral-100 dark:bg-neutral-900"
		ondblclick={() => handle.open(photo.id)}
	>
		<p id="{previewId}-label" class="sr-only">{photo.alt}</p>
		<img
			src={photo.thumb}
			alt=""
			aria-hidden="true"
			draggable="false"
			class="aspect-square w-full object-cover"
		/>
	</div>

	<p id={hintId} class="text-xs text-neutral-500 dark:text-neutral-400">Double-click photo</p>

	<Lightbox.Trigger
		{handle}
		itemId={photo.id}
		class="self-start rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm font-medium text-neutral-900 shadow-sm transition-colors hover:bg-neutral-50 focus:outline-none dark:border-neutral-600 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800 {triggerFocusClass}"
	>
		{#snippet children({ image, morph })}
			<!-- `morph` must target the preview (a sibling of the button), so the
			     hide applies to the visible photo, not this sr-only image. -->
			<img
				{@attach image}
				{@attach () => (preview ? morph(preview) : undefined)}
				src={photo.thumb}
				alt=""
				aria-hidden="true"
				class="sr-only"
			/>
			Open {photo.alt}
		{/snippet}
	</Lightbox.Trigger>
</figure>
