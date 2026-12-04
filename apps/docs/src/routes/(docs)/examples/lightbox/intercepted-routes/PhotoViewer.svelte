<!--
  One Root for the whole example, mounted by the layout around every page of
  it, so the grid's tiles are real Triggers of the viewer. A tile click opens
  the viewer itself (with the morph) and also shallow-navigates to the photo
  URL. The shallow entry then finds the viewer already open on its photo; it
  only has to open it when the URL got there some other way (Forward), and
  close it when the URL leaves (Back).

  That's the SvelteKit form of Next.js's intercepted + parallel routes: while
  the current history entry's shallow target is the photos/[id] route, the
  viewer shows that photo over the grid. A hard load of a photo URL is a real
  navigation with no shallow target, so it renders the standalone page
  (photos/[id]) with the viewer closed.

  Controlled, because the URL drives it from an effect: a controlled `open`
  is plain state, while handle calls belong in event handlers.
-->
<script lang="ts">
	import * as Lightbox from 'ramka-svelte/lightbox';
	import { untrack, type Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import LightboxGallery from '#lib/components/LightboxGallery.svelte';
	import { EXAMPLE_BASE_PATH, interceptedPhotos } from './photos';

	let { children }: { children: Snippet } = $props();

	const PHOTO_ROUTE = '/(docs)/examples/lightbox/intercepted-routes/photos/[id]';

	const photoIds = interceptedPhotos.map((photo) => photo.id);

	function photoUrl(photoId: string) {
		return `${EXAMPLE_BASE_PATH}/photos/${photoId}`;
	}

	function onPhotoUrl() {
		return window.location.pathname.startsWith(`${EXAMPLE_BASE_PATH}/photos/`);
	}

	let open = $state(false);
	let photoId = $state<string | undefined>(undefined);

	// The photo the URL shows: the shallow target, while it is a known photo.
	// Back to the grid entry clears `page.shallow`.
	const routePhotoId = $derived.by(() => {
		if (page.shallow?.route?.id !== PHOTO_ROUTE) return undefined;
		const id = page.shallow.params?.id;
		return photoIds.find((photoId) => photoId === id);
	});

	// Keep the viewer in step with the URL. After a tile click it is already
	// open on that photo; Forward opens it, Back closes it.
	$effect(() => {
		const id = routePhotoId;
		untrack(() => {
			if (id !== undefined) {
				photoId = id;
				open = true;
			} else {
				open = false;
			}
		});
	});

	// A tile click reports its photo before the open, and pushes the URL
	// itself. Swipes while open replace the URL in place, so one Back always
	// closes the viewer. A shallow navigation, so nothing remounts.
	function handleValueChange(nextPhotoId: string) {
		if (!open || !onPhotoUrl()) return;
		void goto(photoUrl(nextPhotoId), { shallow: true, replace: true });
	}

	// A gesture close (Escape, ✕, pull) pops the entry the click pushed, once
	// the close has landed: popping mid-morph would run the navigation between
	// the transition's snapshots. After Back the URL already left the photo.
	function handleOpenChangeComplete(nextOpen: boolean) {
		if (!nextOpen && onPhotoUrl()) history.back();
	}
</script>

<!-- `itemIds` covers route opens (Forward), which happen before the items
     register. -->
<Lightbox.Root
	bind:open
	bind:value={photoId}
	onValueChange={handleValueChange}
	onOpenChangeComplete={handleOpenChangeComplete}
	itemIds={photoIds}
	loop
	scrollTriggerIntoView={[
		{ type: 'onChange', behavior: 'instant' },
		{ type: 'onOpenComplete', behavior: 'instant' }
	]}
>
	{@render children()}
	<LightboxGallery
		items={interceptedPhotos}
		ariaLabel="Gallery photos"
		backdrop="solid"
		captionFallback={interceptedPhotos.find((photo) => photo.id === photoId)?.caption}
	/>
</Lightbox.Root>
