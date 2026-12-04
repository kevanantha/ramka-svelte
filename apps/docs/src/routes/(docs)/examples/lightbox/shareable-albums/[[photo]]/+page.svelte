<script lang="ts">
	import { page } from '$app/state';
	import AlbumsDemo from '../AlbumsDemo.svelte';
	import { findPhoto, photoPageTitle } from '../albums';

	// Metadata for the URL the page loaded with (the demo owns the live title).
	const linked = $derived(findPhoto(page.params.photo));
	const title = $derived(`${photoPageTitle(linked?.photo.id)} — ramka-svelte`);
	const description = $derived(
		linked
			? `${linked.photo.alt}, from ${linked.album.title} by ${linked.album.author.name}.`
			: 'A photo journal where every photo has a shareable link: one lightbox for every album, server-rendered open from the link with defaultPayload. Built with ramka-svelte.'
	);
</script>

<svelte:head>
	<meta name="description" content={description} />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={linked ? linked.photo.alt : description} />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={linked ? linked.photo.alt : description} />
</svelte:head>

<AlbumsDemo initialPhotoId={page.params.photo ?? null} />
