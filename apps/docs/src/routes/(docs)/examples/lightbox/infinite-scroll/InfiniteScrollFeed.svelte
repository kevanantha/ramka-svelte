<!--
  Infinite scroll: one paginated photo list feeding both surfaces.

  - The page feed keeps LOAD_AHEAD_SCREENS screens of photos loaded below
    the viewport, so ordinary scrolling never reaches the end.
  - The open viewer loads the next page when the active slide gets within
    LOAD_AHEAD slides of the end, via Root's onValueChange, which fires for
    swipes, arrow keys and the Previous/Next buttons alike.

  Appending a page appends its ids to Root's `itemIds`. The native
  scroll-snap track grows at the end, so the slide being viewed never moves,
  and the Next button, arrow keys and counter pick up the new count on their
  own.

  The feed never stops growing, so nothing renders every loaded photo:
  Lightbox.VirtualSlides mounts only the slides around the active one, and
  the grid is virtualized by rows (windowed by hand below, no library). When
  the photo being viewed has no mounted tile, `reveal` scrolls its row into
  view and Ramka waits for that Trigger before the close morph.

  The viewer is deliberately minimal: slides, Previous/Next, the zoom capsule
  and Close. No thumbnail strip: without one, each Lightbox.Item takes the
  standalone carousel-slide semantics, so it carries
  aria-roledescription="slide" and a positional aria-label.
-->
<script lang="ts">
	import * as Lightbox from 'ramka-svelte/lightbox';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import X from '@lucide/svelte/icons/x';
	import ZoomIn from '@lucide/svelte/icons/zoom-in';
	import ZoomOut from '@lucide/svelte/icons/zoom-out';
	import { untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import {
		chromeButton,
		chromeButtonGroup,
		chromeButtonMd,
		chromeButtonSegment,
		chromeSegmentDivider,
		triggerFocusClass
	} from '#lib/components/chrome.js';
	import { ramkaPhotos, type ExamplePhoto } from '#lib/example-photos.js';
	import { blurPlaceholderStyle, clearBlurPlaceholder } from '#lib/blur-placeholder.js';

	interface FeedPhoto extends ExamplePhoto {
		id: string;
		alt: string;
		caption: string;
	}

	/** Photos per simulated API page. */
	const PAGE_SIZE = 48;
	/**
	 * How many screens of grid must remain below the viewport; any less and
	 * the next page is requested. Pages keep coming until that buffer is full.
	 */
	const LOAD_AHEAD_SCREENS = 3;
	/**
	 * How close to the end (in slides) the viewer may get before the next page
	 * is requested. Keep it larger than VirtualSlides' `preload` so new slides
	 * exist before their media would be needed: the user should never swipe
	 * into the edge rubber band while the network is still working.
	 */
	const LOAD_AHEAD = 15;
	/** Simulated network latency. */
	const FETCH_DELAY_MS = 500;

	const GAP_PX = 2;
	/** Rows mounted above and below the viewport. */
	const OVERSCAN_ROWS = 3;

	// Same breakpoints as Tailwind's `md` and `lg`.
	const lg = new MediaQuery('(min-width: 1024px)', false);
	const md = new MediaQuery('(min-width: 768px)', false);
	const columns = $derived(lg.current ? 5 : md.current ? 4 : 3);

	/**
	 * Deterministic page contents: the demo cycles a fixed pool of local
	 * assets, so the feed is endless. In a real app this is whatever your API
	 * returns for `?page=n`.
	 */
	function buildPage(page: number): FeedPhoto[] {
		return Array.from({ length: PAGE_SIZE }, (_, i) => {
			const serial = page * PAGE_SIZE + i;
			return {
				...ramkaPhotos[serial % ramkaPhotos.length]!,
				id: `feed-${serial}`,
				alt: `Feed photo ${serial + 1}`,
				caption: `Photo #${serial + 1}`
			};
		});
	}

	/** Simulated paginated API: swap for your real `fetch('/api/photos?page=n')`. */
	function fetchPhotosPage(page: number): Promise<FeedPhoto[]> {
		return new Promise((resolve) => setTimeout(() => resolve(buildPage(page)), FETCH_DELAY_MS));
	}

	let photos = $state.raw<FeedPhoto[]>(buildPage(0));
	let loading = $state(false);

	// The next page to request and an in-flight guard.
	let nextPage = 1;
	let pending = false;

	function loadMore() {
		if (pending) return;
		pending = true;
		loading = true;
		const page = nextPage;
		void fetchPhotosPage(page).then((nextPhotos) => {
			nextPage = page + 1;
			pending = false;
			loading = false;
			// Append-only: existing snap offsets never move. Each photo keeps its
			// own id, so the open viewer stays on the same photo either way.
			photos = [...photos, ...nextPhotos];
		});
	}

	// Viewer pagination: onValueChange fires for every navigation source
	// (swipe, arrow keys, Previous/Next and the opening trigger), so nearing
	// the end by any route requests the next page. The value is the photo's
	// id; `details.index` is its position in the list.
	function handleValueChange(_photoId: string, details: { index: number }) {
		if (details.index >= photos.length - LOAD_AHEAD) loadMore();
	}

	const itemIds = $derived(photos.map((photo) => photo.id));
	const photoIndex = $derived(new Map(itemIds.map((id, index) => [id, index])));

	// Scrolling into the loaded end mid-fetch would rubber-band the whole
	// page, sidebar included. Only the root element's value applies to page
	// scroll.
	$effect(() => {
		const html = document.documentElement;
		const previous = html.style.overscrollBehaviorY;
		html.style.overscrollBehaviorY = 'none';
		return () => {
			html.style.overscrollBehaviorY = previous;
		};
	});

	/* ── Row-virtualized grid (window scroll) ─────────────────────────── */

	let list = $state<HTMLDivElement>();
	// The list's width (for the row height) and its document offset (the
	// scroll margin). Its height also changes with every page; that doesn't
	// matter here.
	let layout = $state({ width: 0, top: 0 });
	let scrollY = $state(0);
	let viewportHeight = $state(0);

	$effect(() => {
		const el = list!;
		const update = () => {
			const width = el.clientWidth;
			const top = el.getBoundingClientRect().top + window.scrollY;
			if (layout.width !== width || layout.top !== top) layout = { width, top };
		};
		untrack(update);
		const observer = new ResizeObserver(update);
		observer.observe(el);
		return () => observer.disconnect();
	});

	function readViewport() {
		scrollY = window.scrollY;
		viewportHeight = window.innerHeight;
	}

	$effect(readViewport);

	const rowHeight = $derived(
		layout.width ? (layout.width - GAP_PX * (columns - 1)) / columns + GAP_PX : 160
	);
	const rowCount = $derived(Math.ceil(photos.length / columns));
	const totalSize = $derived(rowCount * rowHeight);
	const viewportTop = $derived(scrollY - layout.top);
	const viewportBottom = $derived(viewportTop + viewportHeight);
	// Rows near the viewport; nothing until the list has been measured.
	const rows = $derived.by(() => {
		if (!layout.width) return [];
		const first = Math.max(0, Math.floor(viewportTop / rowHeight) - OVERSCAN_ROWS);
		const last = Math.min(rowCount, Math.ceil(viewportBottom / rowHeight) + OVERSCAN_ROWS);
		return Array.from({ length: Math.max(0, last - first) }, (_, i) => first + i);
	});

	// Runs as the page scrolls and when a page lands, so it also chains
	// requests until the buffer below the viewport is full.
	$effect(() => {
		if (!layout.width) return;
		if (totalSize - viewportBottom < LOAD_AHEAD_SCREENS * viewportHeight) untrack(loadMore);
	});

	// The close morph needs its tile on screen. When the photo being viewed is
	// in a row the grid has unmounted, bring that row back: scroll it to the
	// middle of the viewport, as a virtualizer's `scrollToIndex(row, { align:
	// 'center' })` would.
	function reveal({ itemId }: { itemId: string }) {
		const index = photoIndex.get(itemId);
		if (index === undefined) return;
		const row = Math.floor(index / columns);
		const max = document.documentElement.scrollHeight - window.innerHeight;
		const top = layout.top + row * rowHeight - (window.innerHeight - rowHeight) / 2;
		window.scrollTo({ top: Math.min(Math.max(0, top), max), behavior: 'instant' });
	}
</script>

<svelte:window onscroll={readViewport} onresize={readViewport} />

<div class="min-h-screen select-none">
	<!-- scrollTriggerIntoView keeps the (possibly far-scrolled-to) trigger tile
	     positioned for the close morph; instant so the covered page never
	     visibly scrolls. Trigger thumb and slide share one source image, so the
	     thumb bridge covers the open: no reason to hold the morph for decode. -->
	<Lightbox.Root
		{itemIds}
		onValueChange={handleValueChange}
		scrollTriggerIntoView={[
			{ type: 'onChange', behavior: 'instant', reveal },
			{ type: 'onOpenComplete', behavior: 'instant', reveal },
			{ type: 'onClose', behavior: 'instant', reveal }
		]}
		awaitImageDecode={false}
	>
		<div
			class="sticky top-14 z-30 flex shrink-0 items-center justify-between border-b border-black/[0.06] bg-background px-4 py-2.5 md:top-0 dark:border-white/[0.08]"
		>
			<div class="flex flex-col">
				<span
					class="text-[19px] leading-6 font-bold tracking-tight text-neutral-900 dark:text-neutral-50"
				>
					Feed
				</span>
				<span class="text-[11px] leading-4 font-medium text-neutral-500 dark:text-neutral-400">
					{photos.length} photos loaded · scrolls forever
				</span>
			</div>
		</div>

		<!-- Every tile is a Trigger; new pages render new tiles AND new slides
		     from the same array, so the viewer and the feed can never drift. -->
		<div bind:this={list} class="relative" style:height="{totalSize}px">
			{#each rows as row (row)}
				<div class="absolute inset-x-0 top-0" style:transform="translateY({row * rowHeight}px)">
					<div class="grid gap-0.5" style:grid-template-columns="repeat({columns}, minmax(0, 1fr))">
						{#each photos.slice(row * columns, (row + 1) * columns) as photo (photo.id)}
							<Lightbox.Trigger
								itemId={photo.id}
								class="relative block aspect-square cursor-pointer overflow-hidden bg-transparent p-0 md:scroll-mt-16 {triggerFocusClass}"
							>
								{#snippet children({ image })}
									<img
										{@attach image}
										{@attach clearBlurPlaceholder}
										src={photo.thumb}
										srcset="{photo.thumb} {photo.thumbWidth}w, {photo.src} {photo.width}w"
										sizes="(min-width: 1024px) 20vw, (min-width: 768px) 25vw, 33vw"
										width={photo.width}
										height={photo.height}
										alt={photo.alt}
										loading="lazy"
										decoding="async"
										style={blurPlaceholderStyle(photo)}
										class="block size-full object-cover"
									/>
								{/snippet}
							</Lightbox.Trigger>
						{/each}
					</div>
				</div>
			{/each}
		</div>

		<!-- Only reached when scrolling outruns the network. -->
		<div class="flex items-center justify-center py-10" aria-hidden="true">
			<LoaderCircle
				class="h-5 w-5 animate-spin text-neutral-400 transition-opacity {loading
					? 'opacity-100'
					: 'opacity-0'}"
			/>
		</div>

		<Lightbox.Portal>
			<Lightbox.Backdrop class="lightbox-demo-backdrop fixed inset-0 bg-white dark:bg-black" />
			<Lightbox.Content
				aria-label="Feed photos"
				class="lightbox-demo-content lightbox-demo-content-solo fixed inset-0 flex flex-col overscroll-contain outline-none"
			>
				<Lightbox.VirtualSlides
					aria-roledescription="carousel"
					aria-label="Full-size photos"
					preload={2}
					class="lightbox-demo-slides flex-1 gap-5 md:gap-0 [&::-webkit-scrollbar]:hidden"
				>
					{#snippet children(index, itemId)}
						{@const photo = photos[index]!}
						<Lightbox.Slide class="lightbox-demo-slide-pad h-full">
							<Lightbox.Item
								{index}
								{itemId}
								aria-roledescription="slide"
								aria-label="{index + 1} of {photos.length}"
							>
								<Lightbox.Zoom maxZoom={6}>
									<Lightbox.Media
										width={photo.width}
										height={photo.height}
										class="overflow-hidden rounded-none md:rounded-lg"
									>
										<!-- Destination image: no blur placeholder. Every photo has a
										     trigger thumb, so Ramka bridges the open. -->
										<img
											src={photo.src}
											alt={photo.alt}
											width={photo.width}
											height={photo.height}
											loading="eager"
											draggable="false"
											class="select-none"
										/>
									</Lightbox.Media>
								</Lightbox.Zoom>
							</Lightbox.Item>
						</Lightbox.Slide>
					{/snippet}
				</Lightbox.VirtualSlides>

				<!-- Previous / Next: desktop only; mobile swipes. Both disable at
				     the loaded frontier and re-enable when the next page lands. -->
				<div class="lightbox-demo-chrome-hide absolute start-3 top-1/2 z-30 -translate-y-1/2">
					<Lightbox.Previous class={chromeButtonMd} aria-label="Previous photo">
						<ChevronLeft aria-hidden="true" class="h-5 w-5" strokeWidth={2.25} />
					</Lightbox.Previous>
				</div>
				<div class="lightbox-demo-chrome-hide absolute end-3 top-1/2 z-30 -translate-y-1/2">
					<Lightbox.Next class={chromeButtonMd} aria-label="Next photo">
						<ChevronRight aria-hidden="true" class="h-5 w-5" strokeWidth={2.25} />
					</Lightbox.Next>
				</div>

				<div
					class="lightbox-demo-chrome-top lightbox-demo-chrome-hide absolute end-3 top-[calc(0.75rem+env(safe-area-inset-top,0px))] z-30 flex gap-2"
				>
					<div class={chromeButtonGroup}>
						<Lightbox.ZoomOut class={chromeButtonSegment} aria-label="Zoom out">
							<ZoomOut aria-hidden="true" class="h-4 w-4" strokeWidth={2.25} />
						</Lightbox.ZoomOut>
						<Lightbox.ZoomIn
							class="{chromeButtonSegment} {chromeSegmentDivider}"
							aria-label="Zoom in"
						>
							<ZoomIn aria-hidden="true" class="h-4 w-4" strokeWidth={2.25} />
						</Lightbox.ZoomIn>
					</div>
					<Lightbox.Close class={chromeButton} aria-label="Close">
						<X aria-hidden="true" class="h-[18px] w-[18px]" strokeWidth={2.25} />
					</Lightbox.Close>
				</div>

				<!-- The counter proves the append: the total grows while the viewer
				     is open. The pill shows while a page is in flight. -->
				<div
					class="lightbox-demo-chrome-bottom lightbox-demo-chrome-hide pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 px-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
				>
					<Lightbox.Counter
						class="text-[11px] leading-tight text-neutral-500 tabular-nums dark:text-neutral-400"
					>
						{#snippet children({ current, total })}{current} of {total}{/snippet}
					</Lightbox.Counter>
					<div
						class="flex items-center gap-1.5 rounded-full bg-black/[0.05] px-2.5 py-1 text-[11px] font-medium text-neutral-600 transition-opacity dark:bg-white/[0.09] dark:text-neutral-300 {loading
							? 'opacity-100'
							: 'opacity-0'}"
						aria-hidden={!loading}
					>
						<LoaderCircle class="h-3 w-3 animate-spin" />
						Loading more photos
					</div>
				</div>
			</Lightbox.Content>
		</Lightbox.Portal>
	</Lightbox.Root>
</div>
