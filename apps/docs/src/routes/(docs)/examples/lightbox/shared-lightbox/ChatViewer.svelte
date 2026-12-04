<!-- Renders whichever message's photos the opening Trigger's payload carries. -->
<script lang="ts">
	import { getLightboxPayload } from 'ramka-svelte';
	import LightboxGallery from '#lib/components/LightboxGallery.svelte';
	import type { GalleryItem } from '#lib/photos.js';
	import ParticipantAvatar from './ParticipantAvatar.svelte';
	import { VISIBLE_TILES, type ViewerPayload } from './chat-payload';

	// Updates only when an open brings a new payload. Keep lightbox reads in
	// the viewer: rows stay free of lightbox state.
	const payload = getLightboxPayload<ViewerPayload>();

	const items = $derived(
		(payload.current?.images ?? []).map((image): GalleryItem => ({
			id: image.id,
			src: image.photo.src,
			thumb: image.photo.thumb,
			width: image.photo.width,
			height: image.photo.height,
			blurDataURL: image.photo.blurDataURL,
			alt: image.alt,
			caption: image.alt,
			// Photos behind "+N" have no thumbnail on the page to bridge the
			// morph with, so they use the destination image's own blur-up instead.
			destinationBlur: image.indexInMessage >= VISIBLE_TILES
		}))
	);
</script>

<!-- Top-left of the viewer: whose photos these are. Fades and hides with the toolbar. -->
{#snippet senderBadge()}
	{#if payload.current}
		{@const { sender, sentAt } = payload.current}
		<div
			class="lightbox-demo-chrome-top lightbox-demo-chrome-hide absolute start-3 top-[calc(0.75rem+env(safe-area-inset-top,0px))] z-30 flex items-center gap-2.5"
		>
			<ParticipantAvatar person={sender} size="default" />
			<div class="leading-tight">
				<div class="text-[13px] font-semibold text-neutral-900 dark:text-neutral-50">
					{sender.name}
				</div>
				<div class="text-[11px] text-neutral-500 dark:text-neutral-400">{sentAt}</div>
			</div>
		</div>
	{/if}
{/snippet}

<LightboxGallery
	{items}
	ariaLabel={payload.current ? `Photos from ${payload.current.sender.name}` : 'Chat photos'}
	overlay={senderBadge}
/>
