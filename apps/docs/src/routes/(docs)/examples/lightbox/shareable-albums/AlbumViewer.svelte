<!-- One viewer for every album: renders the album the open's payload carries. -->
<script lang="ts">
	import { getLightboxPayload } from 'ramka-svelte';
	import Check from '@lucide/svelte/icons/check';
	import Link2 from '@lucide/svelte/icons/link-2';
	import LightboxGallery from '#lib/components/LightboxGallery.svelte';
	import { chromeButton } from '#lib/components/chrome.js';
	import type { GalleryItem } from '#lib/photos.js';
	import AuthorAvatar from './AuthorAvatar.svelte';
	import { VISIBLE_TILES } from './tiles';
	import type { Album } from './albums';

	let {
		deepLinked,
		initialCaption,
		ssrNoTransitions
	}: {
		deepLinked: boolean;
		initialCaption: string | undefined;
		ssrNoTransitions: boolean;
	} = $props();

	const album = getLightboxPayload<Album>();

	const items = $derived(
		(album.current?.photos ?? []).map((photo, i): GalleryItem => ({
			id: photo.id,
			src: photo.image.src,
			thumb: photo.image.thumb,
			width: photo.image.width,
			height: photo.image.height,
			blurDataURL: photo.image.blurDataURL,
			alt: photo.alt,
			caption: photo.caption,
			// No tile to bridge the morph from (behind "+N"), or a link loading
			// cold: blur up instead.
			destinationBlur: deepLinked || i >= VISIBLE_TILES
		}))
	);

	let copied = $state(false);
	$effect(() => {
		if (!copied) return;
		const timer = window.setTimeout(() => (copied = false), 1600);
		return () => window.clearTimeout(timer);
	});

	function copyLink() {
		void navigator.clipboard?.writeText(window.location.href).then(() => (copied = true));
	}
</script>

<!-- Top-left of the viewer: whose album this is, and a link to the photo. -->
{#snippet albumBadge()}
	{#if album.current}
		{@const current = album.current}
		<div
			class="lightbox-demo-chrome-top lightbox-demo-chrome-hide absolute start-3 top-[calc(0.75rem+env(safe-area-inset-top,0px))] z-30 flex items-center gap-2.5"
		>
			<AuthorAvatar album={current} />
			<div class="leading-tight">
				<div class="text-[13px] font-semibold text-neutral-900 dark:text-neutral-50">
					{current.title}
				</div>
				<div class="text-[11px] text-neutral-500 dark:text-neutral-400">
					{current.author.name}
				</div>
			</div>
			<button type="button" onclick={copyLink} class={chromeButton} aria-label="Copy link to photo">
				{#if copied}
					<Check aria-hidden="true" class="size-4" strokeWidth={2.25} />
				{:else}
					<Link2 aria-hidden="true" class="size-4" strokeWidth={2.25} />
				{/if}
			</button>
			<span role="status" class="sr-only">{copied ? 'Link copied' : ''}</span>
		</div>
	{/if}
{/snippet}

<!-- ssrSlideShift + captionFallback: the server paint of a link shows the
     right slide and caption before hydration. A portal can't be
     server-rendered, so a link renders the viewer in place. -->
<LightboxGallery
	{items}
	ariaLabel={album.current
		? `${album.current.title} by ${album.current.author.name}`
		: 'Album photos'}
	backdrop="solid"
	overlay={albumBadge}
	ssrSlideShift
	captionFallback={initialCaption}
	portalProps={deepLinked
		? {
				container: null,
				class: `relative z-50${ssrNoTransitions ? ' lightbox-demo-ssr-no-transitions' : ''}`
			}
		: undefined}
/>
