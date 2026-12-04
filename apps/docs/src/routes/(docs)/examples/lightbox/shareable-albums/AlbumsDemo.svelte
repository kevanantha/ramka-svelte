<!--
  A photo journal: every album is a card with a cover grid, and all albums
  share one Lightbox.Root. Each Trigger hands the viewer its album as the
  payload. Every photo also has its own URL under the `[[photo]]` optional
  param (/examples/lightbox/shareable-albums/mountains-3), prerendered with
  the viewer already open.
  Port of the original docs' app/(docs)/examples/lightbox/shareable-albums.
-->
<script lang="ts">
	import * as Lightbox from 'ramka-svelte/lightbox';
	import { untrack } from 'svelte';
	import { goto, snapshot } from '$app/navigation';
	import { page } from '$app/state';
	import ExampleShell from '#lib/components/ExampleShell.svelte';
	import { triggerFocusClass } from '#lib/components/chrome.js';
	import { blurPlaceholderStyle, clearBlurPlaceholder } from '#lib/blur-placeholder.js';
	import '#lib/styles/ssr-no-transitions.css';
	import AlbumViewer from './AlbumViewer.svelte';
	import AuthorAvatar from './AuthorAvatar.svelte';
	import { VISIBLE_TILES } from './tiles';
	import { BASE_PATH, albums, findPhoto, photoPageTitle, type Album } from './albums';

	let { initialPhotoId }: { initialPhotoId: string | null } = $props();

	const code = 'rounded bg-neutral-100 px-1 py-0.5 text-xs dark:bg-neutral-800';

	/** One viewer for every album; each Trigger hands it its album as the payload. */
	const viewer = Lightbox.createHandle<Album>();

	function photoUrl(photoId: string): string {
		return `${BASE_PATH}/${encodeURIComponent(photoId)}`;
	}

	// A shallow navigation leaves `page.params` on the URL the page loaded
	// with and reports its own target in `page.shallow`, which Back/Forward
	// also restore.
	const urlPhotoId = $derived(
		(page.shallow ? page.shallow.params?.photo : page.params.photo) ?? null
	);

	// The photo link this page was loaded with, if any, decided once per
	// mount. A link renders the viewer already open, in the server HTML: the
	// unbound `open` + `value` pick the photo, and `defaultPayload` hands the
	// viewer its album, since no Trigger was tapped to provide one.
	const deepLink = untrack(() => findPhoto(initialPhotoId) ?? null);

	// What the lightbox shows right now, written from its callbacks. The URL
	// handler below compares against these so it never replays our own writes.
	let isOpen = $state(deepLink !== null);
	let currentPhotoId = $state(deepLink?.photo.id ?? null);
	// The photo id the URL says (or will say once a pending `goto` lands):
	// the last one written by either direction.
	let lastWrittenPhotoId = untrack(() => urlPhotoId);
	function writeUrl(photoId: string | null, replace: boolean) {
		lastWrittenPhotoId = photoId;
		void goto(photoId ? photoUrl(photoId) : BASE_PATH, { shallow: true, replace });
	}

	// A server-rendered open viewer must not fade in: the skin's open fades
	// run off @starting-style, which applies on first render, and for server
	// HTML that's page load. While this is on, a host class flattens every
	// transition inside (ssr-no-transitions.css), so the server paint is the
	// final frame. It comes off one frame after the first client paint:
	// dropping it in the same style recalc where the strip's data-positioned
	// lands would start the very fades it suppresses. Double rAF, because the
	// first can fire before the pending paint.
	let ssrNoTransitions = $state(deepLink !== null);
	$effect(() => {
		let raf = requestAnimationFrame(() => {
			raf = requestAnimationFrame(() => (ssrNoTransitions = false));
		});
		return () => cancelAnimationFrame(raf);
	});

	// Lightbox → URL. Opening pushes one entry so Back closes the viewer;
	// swiping and closing rewrite it in place. Each write is skipped when the
	// URL already says it, which is the case when the URL drove the change.
	// `goto(…, { shallow: true })` writes history without running a
	// navigation, so the viewer keeps its state mid-swipe.
	function handleValueChange(photoId: string) {
		currentPhotoId = photoId;
		if (!isOpen) return;
		if (lastWrittenPhotoId !== photoId) writeUrl(photoId, true);
	}
	function handleOpenChange(open: boolean) {
		isOpen = open;
		const photoId = currentPhotoId;
		if (open && photoId && lastWrittenPhotoId !== photoId) {
			writeUrl(photoId, false);
		} else if (!open && lastWrittenPhotoId !== null) {
			writeUrl(null, true);
		}
	}

	// URL → lightbox, for Back and Forward. The Root is uncontrolled, so the
	// handle does the work, and `open` takes the album as its payload: there's
	// no `payload` prop to control, the album travels with the open. SvelteKit
	// restores a shallow entry by updating `page.shallow` alone (no navigation
	// event to listen to), so this follows the URL, and skips URLs this page
	// wrote itself: our own writes land a tick later, possibly after the
	// viewer moved on.
	$effect(() => {
		const urlId = urlPhotoId;
		untrack(() => {
			if (urlId === lastWrittenPhotoId) return;
			lastWrittenPhotoId = urlId;
			const target = findPhoto(urlId);
			if (!target) {
				if (isOpen) viewer.close();
				return;
			}
			const current = findPhoto(currentPhotoId);
			if (!isOpen || current?.album !== target.album) {
				viewer.open(target.photo.id, { payload: target.album });
			} else if (current.photo !== target.photo) {
				viewer.goTo(target.photo.id);
			}
		});
	});

	// Back and Forward restore each entry's page scroll, as the browser does
	// for the original (SvelteKit takes scroll restoration over and leaves it
	// alone on shallow entries).
	snapshot({ capture: () => scrollY, restore: (y) => scrollTo(scrollX, y) });

	// History writes never re-run the route's head, so the tab title would
	// stay on the photo the page loaded with.
	const title = $derived(`${photoPageTitle(isOpen ? currentPhotoId : null)} — ramka-svelte`);

	const tileCorners = ['rounded-l-xl', 'rounded-tr-xl', 'rounded-br-xl'];
</script>

<svelte:head>
	<title>{title}</title>
</svelte:head>

<ExampleShell
	title="Shareable albums"
	docsHref="/docs/lightbox/state-lifecycle"
	docsLabel="State & lifecycle docs"
>
	{#snippet description()}
		A photo journal where every photo in every album has its own link, and all albums share one
		<code class={code}>Lightbox.Root</code>. Open a photo, then copy its link or reload: the page
		comes back with the viewer already open on that photo, straight from the server HTML. No Trigger
		was tapped to say which album to show, so the page passes it as
		<code class={code}>defaultPayload</code>, next to <code class={code}>open</code> and
		<code class={code}>value</code>. Back and Forward reopen other albums with
		<code class={code}>handle.open(photoId, {'{ payload }'})</code>.
	{/snippet}

	<!-- Photos behind "+N" have no tile, and they come right after the visible
	     ones, so the closest tile is the "+N" one. scrollTriggerIntoView keeps
	     the tile the close will land on in view behind the solid backdrop, so
	     the morph never ends on a tile scrolled away. A link opens with no
	     open transition and the page at the top, so only `onClose` brings its
	     album's tile into view. `itemIds`: items register in effects, which
	     don't run on the server; this lets the server paint the right counter
	     and slide for a link. -->
	<Lightbox.Root
		handle={viewer}
		open={deepLink !== null}
		value={deepLink?.photo.id}
		defaultPayload={deepLink?.album}
		itemIds={deepLink?.album.photos.map((photo) => photo.id)}
		onValueChange={handleValueChange}
		onOpenChange={handleOpenChange}
		morphTo="closest"
		scrollTriggerIntoView={[
			{ type: 'onChange', behavior: 'instant' },
			{ type: 'onOpenComplete', behavior: 'instant' },
			{ type: 'onClose', behavior: 'instant' }
		]}
	>
		<div class="flex max-w-2xl flex-col gap-10">
			{#each albums as album (album.id)}
				{@render albumCard(album)}
			{/each}
		</div>
		<AlbumViewer
			deepLinked={deepLink !== null}
			initialCaption={deepLink?.photo.caption}
			{ssrNoTransitions}
		/>
	</Lightbox.Root>
</ExampleShell>

{#snippet albumCard(album: Album)}
	{@const tiles = album.photos.slice(0, VISIBLE_TILES)}
	{@const hiddenCount = album.photos.length - tiles.length}
	<article>
		<header class="mb-3 flex items-center gap-3">
			<AuthorAvatar {album} />
			<div class="min-w-0 leading-tight">
				<div class="text-sm font-semibold text-neutral-900 dark:text-neutral-50">
					{album.title}
				</div>
				<div class="text-xs text-neutral-500">
					{album.author.name} · {album.location} · {album.posted}
				</div>
			</div>
		</header>
		<div class="grid h-64 grid-cols-3 grid-rows-2 gap-1 sm:h-80">
			{#each tiles as photo, i (photo.id)}
				{@const overflow = i === VISIBLE_TILES - 1 && hiddenCount > 0}
				<!-- crossfade: the "+N" overlay dissolves into the photo instead of
				     popping. scroll-my-12: breathing room for scrollTriggerIntoView,
				     `block: 'nearest'` would otherwise leave the tile flush with the
				     viewport edge. -->
				<Lightbox.Trigger
					itemId={photo.id}
					payload={album}
					crossfade={overflow ? 'both' : undefined}
					aria-label={overflow
						? `Open ${photo.caption}, ${hiddenCount} more`
						: `Open ${photo.caption}`}
					class="relative block cursor-pointer scroll-my-12 overflow-hidden border-none bg-neutral-200 p-0 dark:bg-neutral-800 {i ===
					0
						? 'col-span-2 row-span-2'
						: ''} {tileCorners[i]} {triggerFocusClass}"
				>
					{#snippet children({ image })}
						<img
							{@attach image}
							{@attach clearBlurPlaceholder}
							src={photo.image.thumb}
							srcset="{photo.image.thumb} {photo.image.thumbWidth}w, {photo.image.src} {photo.image
								.width}w"
							sizes={i === 0 ? '(min-width: 672px) 448px, 66vw' : '(min-width: 672px) 224px, 33vw'}
							width={photo.image.width}
							height={photo.image.height}
							alt=""
							decoding="async"
							style={blurPlaceholderStyle(photo.image)}
							class="block size-full object-cover {tileCorners[i]}"
						/>
						{#if overflow}
							<span
								class="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 text-2xl font-semibold text-white"
							>
								+{hiddenCount}
							</span>
						{/if}
					{/snippet}
				</Lightbox.Trigger>
			{/each}
		</div>
	</article>
{/snippet}
