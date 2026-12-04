<!--
	`Lightbox.VirtualSlides` — `Lightbox.Slides` for galleries too large to
	mount a slide box per item.

	Only a window of slides around the active one is in the DOM. Two empty
	spacers stand in for the rest, sized in CSS to exactly the slides they
	replace, so the track's scroll extent, snap positions and scroll offset are
	the same as a fully mounted track. A window shift resizes the spacers and
	swaps slides in one flush, so nothing on screen moves.

	It is the `Lightbox.Slides` scroll engine with two seams: geometry is
	measured on the mounted window and extended over the whole collection, and
	slide lookups by index are offset by the window start. A swipe can't outrun
	the window: `scroll-snap-stop: always` stops each gesture at the next slide,
	and every discrete jump (keyboard, Previous / Next) happens at rest, landing
	on a slide the window then mounts.

	Requires `itemIds` on `Lightbox.Root`: the full gallery in viewer order.
	Slides must be uniform and scrollport-wide (`flex: 0 0 100%`).
-->
<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { LightboxSlidesProps } from './LightboxSlides.svelte';

	export interface LightboxVirtualSlidesProps extends Omit<
		LightboxSlidesProps,
		'children' | 'ssrSlideShift' | 'preload'
	> {
		/**
		 * How many slides on each side of the active one keep their
		 * `Lightbox.Item` content mounted. Unlike `Lightbox.Slides`, slide boxes
		 * outside this window plus `overscan` aren't mounted at all.
		 * @default 1
		 */
		preload?: number;
		/**
		 * Slide boxes kept mounted beyond the `preload` window on each side of
		 * the active slide. @default 2
		 */
		overscan?: number;
		/**
		 * Renders the slide at a collection index: a `Lightbox.Slide` with a
		 * `Lightbox.Item` carrying the same `index` and `itemId` inside. Only
		 * called for the mounted window.
		 */
		children: Snippet<[index: number, itemId: string]>;
	}

	const GAP_VAR = '--ramka-virtual-slides-gap';

	// Firefox lays out at most ~8.9M px; past this the last slides can't be reached.
	const MAX_TRACK_WIDTH = 8_000_000;

	function readTrackGap(viewport: HTMLElement): string {
		const gap = getComputedStyle(viewport).columnGap;
		return gap === 'normal' || gap === '' ? '0px' : gap;
	}

	/**
	 * Width of the spacer standing in for `slides` unmounted slides. As a flex
	 * item it gets one track gap next to it, so it spans
	 * `slides × (100% + gap) − gap`.
	 */
	function spacerStyle(slides: number): string {
		return (
			`flex: none; width: calc(${slides} * (100% + var(${GAP_VAR}, 0px)) - var(${GAP_VAR}, 0px)); ` +
			'pointer-events: none;'
		);
	}
</script>

<script lang="ts">
	import { DEV } from 'esm-env';
	import { getLightboxContext } from './lightbox-state.svelte';
	import type { TextDirection } from './lightbox-direction';
	import {
		measureSlidesGeometry,
		slidesGeometryIsUniform,
		SLIDE_SELECTOR,
		type SlidesGeometry
	} from './lightbox-slides-geometry';
	import LightboxSlides from './LightboxSlides.svelte';

	let {
		overscan = 2,
		preload = 1,
		children,
		ref = $bindable(null),
		...rest
	}: LightboxVirtualSlidesProps = $props();

	const lightbox = getLightboxContext();
	const itemIds = $derived(lightbox.itemIds);
	const count = $derived(itemIds?.length ?? 0);

	let warned = false;
	$effect(() => {
		if (!DEV || itemIds || warned) return;
		warned = true;
		console.warn(
			'[ramka] Lightbox.VirtualSlides needs `itemIds` on Lightbox.Root: the itemId of every item, in viewer order.'
		);
	});

	$effect(() => lightbox.registerVirtualSlides());

	const radius = $derived(Math.max(1, preload + overscan));
	const start = $derived(Math.max(0, Math.min(lightbox.activeIndex, count - 1) - radius));
	const end = $derived(Math.min(count, lightbox.activeIndex + radius + 1));
	const mounted = $derived.by(() => {
		const ids = itemIds;
		const slides: { index: number; itemId: string }[] = [];
		if (!ids) return slides;
		for (let index = start; index < end; index += 1) {
			slides.push({ index, itemId: ids[index]! });
		}
		return slides;
	});

	function measureGeometry(viewport: HTMLElement, dir: TextDirection): SlidesGeometry {
		viewport.style.setProperty(GAP_VAR, readTrackGap(viewport));
		const measured = measureSlidesGeometry(viewport, dir);
		if (measured.count === 0 || count === 0) {
			return { offsets: [], base: 0, step: viewport.clientWidth || 1, count: 0 };
		}
		const { step } = measured;
		const base = measured.offsets[0]! - start * step;
		if (DEV && !warned) {
			if (!slidesGeometryIsUniform(measured)) {
				warned = true;
				console.warn(
					'[ramka] Lightbox.VirtualSlides needs uniform, scrollport-wide slides (`flex: 0 0 100%`). ' +
						'The mounted slides measured different widths, so positions of the others will be wrong.'
				);
			} else if (count * step > MAX_TRACK_WIDTH) {
				warned = true;
				console.warn(
					`[ramka] Lightbox.VirtualSlides: ${count} slides make a ${Math.round(count * step)}px track, ` +
						'wider than some browsers can lay out, so the last slides may be unreachable.'
				);
			}
		}
		return { offsets: [], base, step, count };
	}

	function resolveSlideElement(viewport: HTMLElement, index: number): HTMLElement | null {
		const offset = index - start;
		if (offset < 0) return null;
		return viewport.querySelectorAll<HTMLElement>(SLIDE_SELECTOR)[offset] ?? null;
	}
</script>

<LightboxSlides {...rest} bind:ref {preload} {measureGeometry} {resolveSlideElement}>
	{#if start > 0}
		<div aria-hidden="true" style={spacerStyle(start)}></div>
	{/if}
	{#each mounted as slide (slide.itemId)}
		{@render children(slide.index, slide.itemId)}
	{/each}
	{#if count - end > 0}
		<div aria-hidden="true" style={spacerStyle(count - end)}></div>
	{/if}
</LightboxSlides>
