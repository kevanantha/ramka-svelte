<!--
  Each tile is a Lightbox.Trigger that also shallow-navigates to the photo URL
  (see PhotoTile): the click opens the viewer through the gesture path, so it
  morphs from the tile, and the same click pushes the photo URL while this
  page stays on screen (the layout's PhotoViewer follows it). A refresh on a
  photo URL still renders a different presentation (the standalone page,
  photos/[id]).
-->
<script lang="ts">
	import { page } from '$app/state';
	import ExampleShell from '#lib/components/ExampleShell.svelte';
	import PhotoTile from './PhotoTile.svelte';
	import { EXAMPLE_PAGE_TITLE, interceptedPhotos, interceptedPhotoTitle } from './photos';

	const PHOTO_ROUTE = '/(docs)/examples/lightbox/intercepted-routes/photos/[id]';

	// The photo the URL shows while the viewer is up over the grid.
	const shownPhoto = $derived(
		page.shallow?.route?.id === PHOTO_ROUTE
			? interceptedPhotos.find((photo) => photo.id === page.shallow?.params?.id)
			: undefined
	);

	const title = $derived(
		`${shownPhoto ? interceptedPhotoTitle(shownPhoto) : EXAMPLE_PAGE_TITLE} — ramka-svelte`
	);

	const description =
		'A photo grid wired to SvelteKit shallow routing: clicking a tile morphs the lightbox open and shallow-navigates to the photo URL; loading that URL cold renders a standalone photo page instead. Built with ramka-svelte.';
	// Share cards describe the grid, whatever photo the live title follows.
	const cardTitle = `${EXAMPLE_PAGE_TITLE} — ramka-svelte`;
</script>

<svelte:head>
	<!-- Swipes replace the photo URL, and the title follows it. -->
	<title>{title}</title>
	<meta name="description" content={description} />
	<meta property="og:title" content={cardTitle} />
	<meta property="og:description" content={description} />
	<meta name="twitter:title" content={cardTitle} />
	<meta name="twitter:description" content={description} />
</svelte:head>

<ExampleShell
	title="Intercepted routes"
	docsHref="/docs/lightbox/state-lifecycle"
	docsLabel="State & lifecycle docs"
>
	{#snippet description()}
		The nextgram pattern with a morph, SvelteKit style: one controlled lightbox in the layout,
		opened over the grid while the current history entry is a shallow navigation to /photos/[id]
		(goto with shallow: true). Every tile is a Lightbox.Trigger rendered as the photo's link (href),
		so a click morphs the viewer open from the tile and shallow-navigates to the URL in one go,
		while Cmd/Ctrl-click and middle-click open the photo page in a new tab. Swiping rewrites the URL
		in place, closing morphs back onto the tile and pops the entry, and browser Back and Forward
		close and reopen the viewer. Hard-loading a photo URL skips the viewer entirely and renders a
		standalone photo page: one URL, two presentations.
	{/snippet}

	<div class="grid max-w-2xl grid-cols-2 gap-4 sm:grid-cols-3">
		{#each interceptedPhotos as photo (photo.id)}
			<PhotoTile {photo} />
		{/each}
	</div>
</ExampleShell>
