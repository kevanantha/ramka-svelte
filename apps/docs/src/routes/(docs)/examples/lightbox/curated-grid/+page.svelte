<!--
  A vacation-rental listing whose cover grid shows five of 21 photos. The last
  tile stands in for the photos without a tile (`overflowItemIds`).
  Port of the original docs' app/(docs)/examples/lightbox/curated-grid.
-->
<script lang="ts">
	import * as Lightbox from 'ramka-svelte/lightbox';
	import Bath from '@lucide/svelte/icons/bath';
	import BedDouble from '@lucide/svelte/icons/bed-double';
	import Grip from '@lucide/svelte/icons/grip';
	import MapPin from '@lucide/svelte/icons/map-pin';
	import Star from '@lucide/svelte/icons/star';
	import Users from '@lucide/svelte/icons/users';
	import Waves from '@lucide/svelte/icons/waves';
	import Wifi from '@lucide/svelte/icons/wifi';
	import type { Component } from 'svelte';
	import ExampleShell from '#lib/components/ExampleShell.svelte';
	import LightboxGallery from '#lib/components/LightboxGallery.svelte';
	import { triggerFocusClass } from '#lib/components/chrome.js';
	import { buttonClass } from '#lib/components/ui.js';
	import { blurPlaceholderStyle, clearBlurPlaceholder } from '#lib/blur-placeholder.js';
	import { coverPhotoIds, listingPhotos } from './listing-data';

	const code = 'rounded bg-neutral-100 px-1 py-0.5 text-xs dark:bg-neutral-800';
	const separator = 'h-px w-full shrink-0 bg-border';

	const tour = Lightbox.createHandle();

	const coverIds = new Set<string>(coverPhotoIds);
	const coverPhotos = coverPhotoIds.map((id) => listingPhotos.find((photo) => photo.id === id)!);
	/** Photos with no tile on the page: the last tile stands in for them. */
	const offPagePhotoIds = listingPhotos
		.filter((photo) => !coverIds.has(photo.id))
		.map((photo) => photo.id);

	const galleryItems = listingPhotos.map((photo) => ({
		...photo,
		// No tile on the page to bridge the morph from, so blur up instead.
		destinationBlur: !coverIds.has(photo.id)
	}));

	/**
	 * Cover grid corners: on mobile the cover spans the top row over a 2×2 grid;
	 * from `md` it's the tall left column of a 3-column grid. The radius goes on
	 * the Trigger as well as the image, since the morph reads it from the Trigger.
	 */
	const tileCorners = [
		'rounded-t-xl md:rounded-tr-none md:rounded-l-xl',
		'',
		'md:rounded-tr-xl',
		'rounded-bl-xl md:rounded-bl-none',
		'rounded-br-xl'
	];

	const amenities: {
		icon: Component<{ class?: string; 'aria-hidden'?: 'true' }>;
		label: string;
	}[] = [
		{ icon: Waves, label: 'Heated infinity pool' },
		{ icon: BedDouble, label: 'Primary suite with sea view' },
		{ icon: Bath, label: 'Freestanding soaking tub' },
		{ icon: Wifi, label: 'Fast wifi, 600 Mbps' },
		{ icon: Users, label: 'Great for families' }
	];
</script>

<ExampleShell
	title="Curated grid"
	docsHref="/docs/lightbox/view-transitions"
	docsLabel="View transitions docs"
>
	{#snippet description()}
		A vacation-rental listing whose cover grid shows the host&apos;s five picks out of a 21-photo
		tour: the cover shot, then one photo per room. Every photo opens in the viewer, but most have no
		tile on the page.
		<code class={code}>morphTo="closest"</code> would close those onto the nearest tile by position,
		which shows a different photo: the double-height lounge would shrink into the living-room tile.
		Instead, the last tile lists them in <code class={code}>overflowItemIds</code>, so they all
		close onto it with a crossfade, while the five cover photos still morph back to their own tiles.
	{/snippet}

	<!-- scrollTriggerIntoView keeps the tile the close will land on in view
	     behind the solid backdrop, so the morph never ends on a tile scrolled
	     away. -->
	<Lightbox.Root
		handle={tour}
		loop
		scrollTriggerIntoView={[
			{ type: 'onChange', behavior: 'instant' },
			{ type: 'onOpenComplete', behavior: 'instant' }
		]}
	>
		<div class="max-w-4xl pb-6">
			<div class="mb-4">
				<h2 class="text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50">
					Casa Alba, a whitewashed villa above the bay
				</h2>
				<div
					class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-neutral-600 dark:text-neutral-400"
				>
					<span
						class="inline-flex items-center gap-1 font-medium text-neutral-900 dark:text-neutral-100"
					>
						<Star aria-hidden="true" class="size-3.5 fill-current" /> 4.96
					</span>
					<span class="underline underline-offset-2">128 reviews</span>
					<span class="inline-flex items-center gap-1">
						<MapPin aria-hidden="true" class="size-3.5" /> Marbella, Spain
					</span>
				</div>
			</div>

			<div
				class="relative grid grid-cols-2 gap-1.5 md:aspect-[2.2/1] md:grid-cols-[2fr_1fr_1fr] md:grid-rows-2"
			>
				{#each coverPhotos as photo, i (photo.id)}
					{@const cover = i === 0}
					{@const corners = tileCorners[i] ?? ''}
					<!-- The last tile also stands in for every photo without a tile:
					     closing on one lands here, crossfading since the tile shows a
					     different photo. scroll-my-12 gives scrollTriggerIntoView
					     breathing room: `block: 'nearest'` would otherwise leave the
					     tile flush with the viewport edge. -->
					<Lightbox.Trigger
						itemId={photo.id}
						overflowItemIds={i === coverPhotos.length - 1 ? offPagePhotoIds : undefined}
						aria-label="Open {photo.label}"
						class="group relative block cursor-pointer scroll-my-12 overflow-hidden border-none bg-neutral-200 p-0 dark:bg-neutral-800 {cover
							? 'col-span-2 aspect-[3/2] md:col-span-1 md:row-span-2 md:aspect-auto'
							: 'aspect-[4/3] md:aspect-auto'} {corners} {triggerFocusClass}"
					>
						{#snippet children({ image })}
							<img
								{@attach image}
								{@attach clearBlurPlaceholder}
								src={photo.thumb}
								srcset="{photo.thumb} {photo.thumbWidth}w, {photo.src} {photo.width}w"
								sizes={cover ? '(min-width: 768px) 440px, 100vw' : '(min-width: 768px) 220px, 50vw'}
								width={photo.width}
								height={photo.height}
								alt={photo.alt}
								loading={cover ? 'eager' : 'lazy'}
								fetchpriority={cover ? 'high' : undefined}
								decoding="async"
								style={blurPlaceholderStyle(photo)}
								class="block size-full object-cover {corners}"
							/>
							<span
								aria-hidden="true"
								class="pointer-events-none absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/10"
							></span>
						{/snippet}
					</Lightbox.Trigger>
				{/each}
				<!-- Starts the tour at the first photo, morphing from the cover tile. -->
				<button
					type="button"
					onclick={() => tour.open(listingPhotos[0]!.id)}
					class="absolute end-3 bottom-3 inline-flex items-center gap-1.5 rounded-lg border border-neutral-900/80 bg-white px-3 py-1.5 text-[13px] font-medium text-neutral-900 shadow-sm transition-colors hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 dark:border-white/20 dark:bg-neutral-900 dark:text-neutral-50 dark:hover:bg-neutral-800"
				>
					<Grip aria-hidden="true" class="size-4" />
					Show all {listingPhotos.length} photos
				</button>
			</div>

			<div class="mt-8 grid gap-8 md:grid-cols-[1fr_300px]">
				<div>
					<h3 class="text-lg font-semibold text-neutral-900 dark:text-neutral-50">
						Entire villa hosted by Claire
					</h3>
					<p class="text-sm text-neutral-600 dark:text-neutral-400">
						10 guests · 5 bedrooms · 6 beds · 4.5 baths
					</p>
					<div role="separator" class="my-6 {separator}"></div>
					<ul class="grid gap-4 text-sm text-neutral-700 sm:grid-cols-2 dark:text-neutral-300">
						{#each amenities as { icon: Icon, label } (label)}
							<li class="flex items-center gap-3">
								<Icon aria-hidden="true" class="size-5 shrink-0 text-neutral-500" />
								{label}
							</li>
						{/each}
					</ul>
					<div role="separator" class="my-6 {separator}"></div>
					<p class="text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
						Set on a quiet hillside ten minutes from the old town, Casa Alba opens onto a pool
						terrace with views across the bay. Inside, a double-height lounge, a kitchen built for
						long dinners, and five bedrooms spread over two floors.
					</p>
				</div>

				<aside
					class="h-fit rounded-xl border border-neutral-200 p-5 shadow-sm dark:border-neutral-800"
				>
					<div class="text-xl font-semibold text-neutral-900 dark:text-neutral-50">
						€1,240 <span class="text-sm font-normal text-neutral-500">night</span>
					</div>
					<button type="button" class="mt-4 w-full {buttonClass()}">Reserve</button>
					<p class="mt-2 text-center text-xs text-neutral-500">You won&apos;t be charged yet</p>
					<div role="separator" class="my-4 {separator}"></div>
					<div class="flex items-center gap-3">
						<!-- The original's shadcn Avatar (size lg). -->
						<span
							class="relative flex size-10 shrink-0 rounded-full select-none after:absolute after:inset-0 after:rounded-full after:border after:border-border after:mix-blend-darken dark:after:mix-blend-lighten"
						>
							<img
								src="/photos/agent-claire.jpg"
								alt=""
								width="150"
								height="150"
								class="aspect-square size-full rounded-full object-cover"
							/>
						</span>
						<div class="text-sm">
							<div class="font-medium text-neutral-900 dark:text-neutral-50">Claire Rousseau</div>
							<div class="text-neutral-500">Superhost · 6 years hosting</div>
						</div>
					</div>
				</aside>
			</div>
		</div>

		<LightboxGallery items={galleryItems} ariaLabel="Casa Alba photo tour" backdrop="solid" />
	</Lightbox.Root>
</ExampleShell>
