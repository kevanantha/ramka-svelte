// Port of ramka's `lightbox-thumbnail-strip.test.tsx`. The helpers and mocks
// are the original's; the React trees are `fixtures/thumbnail-strip/StripGallery.svelte`.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import type { TextDirection } from '../../lib/lightbox/lightbox-direction';
import KeyedStripGallery from './fixtures/thumbnail-strip/KeyedStripGallery.svelte';
import StripGallery from './fixtures/thumbnail-strip/StripGallery.svelte';
import { act, fireEvent, render, screen } from './test-utils';

const WIDTH = 100;
const THUMB = 40;
const THUMB_GAP = 8;
const THUMB_STEP = THUMB + THUMB_GAP;

const roInstances = new Set<{ cb: ResizeObserverCallback }>();

let rafSeq = 0;
const rafCallbacks = new Map<number, FrameRequestCallback>();
let scrollTimelineEnabled = false;

type LinkCall = {
	target: Element;
	keyframes: Keyframe[];
	timeline: { source: Element; axis?: string };
	anim: {
		play: ReturnType<typeof vi.fn>;
		pause: ReturnType<typeof vi.fn>;
		cancel: ReturnType<typeof vi.fn>;
		playState: string;
		effect: MockKeyframeEffect | null;
	};
};

const linkCalls: LinkCall[] = [];

function flushRaf() {
	const callbacks = [...rafCallbacks.entries()];
	rafCallbacks.clear();
	callbacks.forEach(([, cb]) => cb(0));
}

function flushResizeObservers() {
	act(() => {
		roInstances.forEach((o) => o.cb([], o as unknown as ResizeObserver));
	});
	act(() => flushRaf());
}

function setupSlidesGeometry(viewport: HTMLElement, count: number, dir: TextDirection = 'ltr') {
	let scrollLeft = 0;
	Object.defineProperty(viewport, 'clientWidth', { configurable: true, get: () => WIDTH });
	Object.defineProperty(viewport, 'scrollWidth', { configurable: true, get: () => WIDTH * count });
	Object.defineProperty(viewport, 'scrollLeft', {
		configurable: true,
		get: () => scrollLeft,
		set: (v: number) => {
			scrollLeft = v;
		}
	});
	const slides = viewport.querySelectorAll<HTMLElement>('[data-ramka-slide]');
	slides.forEach((slide, i) => {
		// RTL packs slide 0 against the client box's right edge and overflows
		// leftward, so `offsetLeft` runs negative from 0. See applySlideGeometry.
		const offsetLeft = (dir === 'rtl' ? -i : i) * WIDTH;
		Object.defineProperty(slide, 'offsetLeft', { configurable: true, get: () => offsetLeft });
		Object.defineProperty(slide, 'offsetWidth', { configurable: true, get: () => WIDTH });
	});
	flushResizeObservers();
}

const THUMBNAIL_STRIP_WIDTH = 320;

function setupThumbGeometry(
	track: HTMLElement,
	count: number,
	widths?: number[],
	dir: TextDirection = 'ltr'
) {
	const tabs = track.querySelectorAll<HTMLElement>('[role="tab"]');
	const resolved = widths ?? Array.from({ length: count }, () => THUMB);
	expect(tabs.length).toBe(count);
	expect(resolved.length).toBe(count);

	const trackWidth =
		resolved.reduce((total, w) => total + w, 0) + THUMB_GAP * Math.max(0, count - 1);
	// RTL packs thumb 0 against the right edge and walks left from there.
	let left = dir === 'rtl' ? trackWidth : 0;
	const lefts: number[] = [];
	for (let i = 0; i < count; i++) {
		if (dir === 'rtl') left -= resolved[i]!;
		lefts.push(left);
		left += dir === 'rtl' ? -THUMB_GAP : resolved[i]! + THUMB_GAP;
	}

	tabs.forEach((tab, i) => {
		const w = resolved[i]!;
		const x = lefts[i]!;
		Object.defineProperty(tab, 'offsetLeft', {
			configurable: true,
			get: () => x
		});
		Object.defineProperty(tab, 'offsetWidth', { configurable: true, get: () => w });
		// Prefer getBoundingClientRect in ThumbnailStrip — include flex gap in the stride.
		tab.getBoundingClientRect = () =>
			({
				x,
				y: 0,
				top: 0,
				left: x,
				right: x + w,
				bottom: THUMB,
				width: w,
				height: THUMB,
				toJSON: () => ({})
			}) as DOMRect;
	});
	flushResizeObservers();
}

function setupThumbnailStripRoot(root: HTMLElement, width = THUMBNAIL_STRIP_WIDTH) {
	Object.defineProperty(root, 'clientWidth', { configurable: true, get: () => width });
	flushResizeObservers();
}

function swipeTo(viewport: HTMLElement, index: number, dir: TextDirection = 'ltr') {
	act(() => {
		const inline = index * WIDTH;
		viewport.scrollLeft = dir === 'rtl' ? -inline || 0 : inline;
		fireEvent.scroll(viewport);
		flushRaf();
	});
}

function endScroll(viewport: HTMLElement) {
	act(() => {
		fireEvent(viewport, new Event('scrollend'));
	});
}

function readTranslateX(el: HTMLElement): number {
	const t = el.style.transform;
	const m = /translate3d\(([-\d.]+)px/.exec(t);
	return m ? Number(m[1]) : 0;
}

class MockScrollTimeline {
	source: Element;
	axis?: string;
	constructor(options: { source: Element; axis?: string }) {
		this.source = options.source;
		this.axis = options.axis;
	}
}

class MockKeyframeEffect {
	target: Element;
	keyframes: Keyframe[];
	options: KeyframeEffectOptions;
	constructor(
		target: Element,
		keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
		options?: number | KeyframeEffectOptions
	) {
		this.target = target;
		this.keyframes = Array.isArray(keyframes) ? keyframes : [];
		this.options = typeof options === 'number' ? { duration: options } : (options ?? {});
	}
}

class MockAnimation {
	effect: MockKeyframeEffect | null;
	timeline: MockScrollTimeline | null;
	playState = 'idle';
	play = vi.fn(() => {
		this.playState = 'running';
	});
	pause = vi.fn(() => {
		this.playState = 'paused';
	});
	cancel = vi.fn(() => {
		this.playState = 'idle';
	});
	commitStyles = vi.fn();
	finished = Promise.resolve(this as unknown as Animation);
	ready = Promise.resolve(this as unknown as Animation);
	constructor(effect: MockKeyframeEffect | null, timeline: MockScrollTimeline | null = null) {
		this.effect = effect;
		this.timeline = timeline;
		if (effect && timeline) {
			linkCalls.push({
				target: effect.target,
				keyframes: effect.keyframes,
				timeline,
				anim: this
			});
		}
	}
}

beforeEach(() => {
	roInstances.clear();
	rafCallbacks.clear();
	rafSeq = 0;
	linkCalls.length = 0;
	scrollTimelineEnabled = false;

	vi.stubGlobal(
		'ResizeObserver',
		class {
			cb: ResizeObserverCallback;
			constructor(cb: ResizeObserverCallback) {
				this.cb = cb;
				roInstances.add(this);
			}
			observe() {}
			unobserve() {}
			disconnect() {
				roInstances.delete(this);
			}
		}
	);

	vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
		const id = ++rafSeq;
		rafCallbacks.set(id, cb);
		return id;
	});
	vi.stubGlobal('cancelAnimationFrame', (id: number) => {
		rafCallbacks.delete(id);
	});
});

afterEach(() => {
	vi.unstubAllGlobals();
	Reflect.deleteProperty(HTMLElement.prototype, 'animate');
});

function enableScrollTimeline() {
	scrollTimelineEnabled = true;
	vi.stubGlobal('ScrollTimeline', MockScrollTimeline);
	vi.stubGlobal('KeyframeEffect', MockKeyframeEffect);
	vi.stubGlobal('Animation', MockAnimation);
}

describe('Lightbox.ThumbnailStrip', () => {
	it('publishes identity data attrs and registers a tablist', () => {
		render(StripGallery);
		const slides = screen.getByTestId('slides');
		setupSlidesGeometry(slides, 5);

		const track = screen.getByTestId('thumbnail-strip-track');
		setupThumbGeometry(track, 5);

		expect(screen.getByTestId('thumbnail-strip')).toHaveAttribute('data-ramka-thumbnail-strip');
		expect(track).toHaveAttribute('data-ramka-thumbnail-strip-track');
		expect(track).toHaveAttribute('role', 'tablist');
		expect(screen.getByText('item 0').closest('[role="tabpanel"]')).toBeTruthy();
		// Positioned lands in the mount layout effect (i.e. before first client
		// paint) — SSR HTML lacks it, so consumers can hide the strip until the
		// track has been placed. See LightboxThumbnailStripDataAttributes.
		expect(screen.getByTestId('thumbnail-strip')).toHaveAttribute('data-positioned');
	});

	it('JS fallback mirrors Slides scrollLeft onto the track transform', () => {
		expect(scrollTimelineEnabled).toBe(false);

		render(StripGallery, { count: 5 });
		const slides = screen.getByTestId('slides');
		setupSlidesGeometry(slides, 5);

		const root = screen.getByTestId('thumbnail-strip');
		const track = screen.getByTestId('thumbnail-strip-track');
		setupThumbnailStripRoot(root);
		setupThumbGeometry(track, 5);

		expect(readTranslateX(track)).toBe(0);

		swipeTo(slides, 2);
		expect(readTranslateX(track)).toBeCloseTo(-2 * THUMB_STEP, 5);

		swipeTo(slides, 4);
		expect(readTranslateX(track)).toBeCloseTo(-4 * THUMB_STEP, 5);
	});

	it('JS fallback centers variable-width thumbs by midpoint travel', () => {
		render(StripGallery, { count: 3 });
		const slides = screen.getByTestId('slides');
		setupSlidesGeometry(slides, 3);

		const root = screen.getByTestId('thumbnail-strip');
		const track = screen.getByTestId('thumbnail-strip-track');
		setupThumbnailStripRoot(root);
		// Landscape / portrait / landscape — unequal strides between centers.
		setupThumbGeometry(track, 3, [80, 40, 80]);

		// Centers at 40, 108, 176 → travels 0, 68, 136.
		expect(readTranslateX(track)).toBe(0);

		swipeTo(slides, 1);
		expect(readTranslateX(track)).toBeCloseTo(-68, 5);

		swipeTo(slides, 2);
		expect(readTranslateX(track)).toBeCloseTo(-136, 5);

		expect(track.style.paddingInlineStart).toBe('120px'); // (320 - 80) / 2
		expect(track.style.paddingInlineEnd).toBe('120px');
	});

	// Port-only: a moved thumb's cleanup runs after the thumb now at its old
	// index registered, and must not unregister it (/debug/dynamic-items).
	it('measures every thumb after items shift while open', async () => {
		const { rerender } = render(KeyedStripGallery, { ids: ['a', 'b', 'c'] });
		const root = screen.getByTestId('thumbnail-strip');
		const track = screen.getByTestId('thumbnail-strip-track');
		const slides = screen.getByTestId('slides');
		setupThumbnailStripRoot(root);
		const endTravel = () => track.style.getPropertyValue('--lightbox-thumbnail-strip-travel');

		await rerender({ ids: ['z', 'a', 'b', 'c'] });
		setupSlidesGeometry(slides, 4);
		setupThumbGeometry(track, 4);
		expect(endTravel()).toBe(`${-3 * THUMB_STEP}px`);
		swipeTo(slides, 1);
		expect(readTranslateX(track)).toBeCloseTo(-THUMB_STEP, 5);

		await rerender({ ids: ['a', 'b', 'c'] });
		setupSlidesGeometry(slides, 3);
		setupThumbGeometry(track, 3);
		expect(endTravel()).toBe(`${-2 * THUMB_STEP}px`);
		swipeTo(slides, 2);
		expect(readTranslateX(track)).toBeCloseTo(-2 * THUMB_STEP, 5);
	});

	it('links the track to Slides via ScrollTimeline when available', () => {
		enableScrollTimeline();

		render(StripGallery, { count: 5 });
		const slides = screen.getByTestId('slides');
		setupSlidesGeometry(slides, 5);

		const root = screen.getByTestId('thumbnail-strip');
		const track = screen.getByTestId('thumbnail-strip-track');
		setupThumbnailStripRoot(root);
		setupThumbGeometry(track, 5);

		const link = linkCalls[linkCalls.length - 1];
		expect(link).toBeTruthy();
		expect(link!.target).toBe(track);
		expect(link!.timeline.source).toBe(slides);
		// Logical axis so progress runs from the inline-start edge under RTL.
		expect(link!.timeline.axis).toBe('inline');
		expect(link!.anim.play).toHaveBeenCalled();

		const travel = 4 * THUMB_STEP;
		expect(link!.keyframes[0]).toMatchObject({ transform: 'translate3d(0px, 0, 0)' });
		expect(link!.keyframes[1]).toMatchObject({
			transform: `translate3d(${-travel}px, 0, 0)`
		});
		// Firefox requires a non-zero duration for ScrollTimeline effects to apply.
		expect(link!.anim.effect?.options).toMatchObject({ duration: 1, fill: 'both' });
	});

	it('drops the ScrollTimeline link while Content is zoomed and re-arms on unzoom', async () => {
		enableScrollTimeline();

		render(StripGallery, { count: 5 });
		const slides = screen.getByTestId('slides');
		setupSlidesGeometry(slides, 5);
		const root = screen.getByTestId('thumbnail-strip');
		const track = screen.getByTestId('thumbnail-strip-track');
		setupThumbnailStripRoot(root);
		setupThumbGeometry(track, 5);
		endScroll(slides);

		const link = linkCalls[linkCalls.length - 1];
		expect(link).toBeTruthy();

		// Park on slide 2 — the drift only shows at non-zero scroll positions
		// (progress = scroll / range, and zoom overflow grows the range).
		swipeTo(slides, 2);
		endScroll(slides);
		const linksBefore = linkCalls.length;

		const dialog = screen.getByRole('dialog');
		await act(async () => {
			dialog.setAttribute('data-zoomed', '');
			// MutationObserver delivers as a microtask.
			await Promise.resolve();
			flushRaf();
		});

		// Zoomed: the ScrollTimeline link is gone (its whole-range progress
		// mapping distorts when zoom overflow grows scrollWidth) and the JS
		// mirror pins the track at the measured snap-position travel instead.
		expect(link!.anim.cancel).toHaveBeenCalled();
		expect(linkCalls.length).toBe(linksBefore);
		expect(readTranslateX(track)).toBeCloseTo(-2 * THUMB_STEP, 5);

		await act(async () => {
			dialog.removeAttribute('data-zoomed');
			await Promise.resolve();
			flushRaf();
		});

		// Unzoomed: a fresh ScrollTimeline link is armed.
		expect(linkCalls.length).toBeGreaterThan(linksBefore);
		const rearmed = linkCalls[linkCalls.length - 1];
		expect(rearmed!.timeline.source).toBe(slides);
		expect(rearmed!.anim.play).toHaveBeenCalled();
	});

	it('waits for the zoom overflow to leave scrollWidth before re-arming on unzoom', async () => {
		enableScrollTimeline();

		render(StripGallery, { count: 5 });
		const slides = screen.getByTestId('slides');
		setupSlidesGeometry(slides, 5);
		const root = screen.getByTestId('thumbnail-strip');
		const track = screen.getByTestId('thumbnail-strip-track');
		setupThumbnailStripRoot(root);
		setupThumbGeometry(track, 5);
		endScroll(slides);

		swipeTo(slides, 4);
		endScroll(slides);

		const dialog = screen.getByRole('dialog');
		await act(async () => {
			dialog.setAttribute('data-zoomed', '');
			await Promise.resolve();
			flushRaf();
		});
		const linksWhileZoomed = linkCalls.length;

		// WebKit: the zoomed media's overflow outlives `data-zoomed` by a few frames.
		let overflow = 40;
		Object.defineProperty(slides, 'scrollWidth', {
			configurable: true,
			get: () => WIDTH * 5 + overflow
		});
		await act(async () => {
			dialog.removeAttribute('data-zoomed');
			await Promise.resolve();
			flushRaf();
		});

		expect(linkCalls.length).toBe(linksWhileZoomed);
		expect(readTranslateX(track)).toBeCloseTo(-4 * THUMB_STEP, 5);

		overflow = 0;
		act(() => flushRaf());

		expect(linkCalls.length).toBeGreaterThan(linksWhileZoomed);
	});

	it('thumb click cancels the ScrollTimeline link, scrubs via WAAPI, then re-arms ScrollTimeline', async () => {
		enableScrollTimeline();

		const scrubPause = vi.fn();
		const scrubPlay = vi.fn();
		const scrubCancel = vi.fn();
		const elementAnimate = vi.fn(() => {
			const anim = {
				pause: scrubPause,
				play: scrubPlay,
				cancel: scrubCancel,
				commitStyles: vi.fn(),
				finished: Promise.resolve(),
				currentTime: 0
			};
			return anim as unknown as Animation;
		});
		Object.defineProperty(HTMLElement.prototype, 'animate', {
			configurable: true,
			writable: true,
			value: elementAnimate
		});

		render(StripGallery, { count: 5 });
		const slides = screen.getByTestId('slides');
		setupSlidesGeometry(slides, 5);
		const root = screen.getByTestId('thumbnail-strip');
		const track = screen.getByTestId('thumbnail-strip-track');
		setupThumbnailStripRoot(root);
		setupThumbGeometry(track, 5);
		endScroll(slides);

		const link = linkCalls[linkCalls.length - 1];
		expect(link).toBeTruthy();
		const linksBefore = linkCalls.length;

		vi.spyOn(window, 'getComputedStyle').mockReturnValue({
			transform: 'none'
		} as CSSStyleDeclaration);

		await act(async () => {
			fireEvent.click(screen.getByTestId('thumb-3'));
			await Promise.resolve();
			await Promise.resolve();
			flushRaf();
			flushRaf();
		});

		expect(screen.getByTestId('thumb-3')).toHaveAttribute('data-active');
		// Pausing still retargets on the Slides jump (Safari) — cancel instead.
		expect(link!.anim.cancel).toHaveBeenCalled();
		expect(elementAnimate).toHaveBeenCalled();
		expect(scrubPause).toHaveBeenCalled();
		expect(scrubPlay).toHaveBeenCalled();
		// Scrub fill stays until a fresh ScrollTimeline is ready, then drops —
		// not a permanent JS scroll mirror.
		expect(linkCalls.length).toBeGreaterThan(linksBefore);
		expect(scrubCancel).toHaveBeenCalled();
		expect(track.style.transform).toBe('');
	});

	it('keyboard arrow nav scrubs the thumbnail strip like a thumb click', async () => {
		enableScrollTimeline();

		const scrubPlay = vi.fn();
		const elementAnimate = vi.fn(() => {
			const anim = {
				pause: vi.fn(),
				play: scrubPlay,
				cancel: vi.fn(),
				commitStyles: vi.fn(),
				finished: Promise.resolve(),
				currentTime: 0
			};
			return anim as unknown as Animation;
		});
		Object.defineProperty(HTMLElement.prototype, 'animate', {
			configurable: true,
			writable: true,
			value: elementAnimate
		});

		render(StripGallery, { count: 5 });
		const slides = screen.getByTestId('slides');
		setupSlidesGeometry(slides, 5);
		const root = screen.getByTestId('thumbnail-strip');
		const track = screen.getByTestId('thumbnail-strip-track');
		setupThumbnailStripRoot(root);
		setupThumbGeometry(track, 5);
		endScroll(slides);

		const link = linkCalls[linkCalls.length - 1];
		expect(link).toBeTruthy();

		vi.spyOn(window, 'getComputedStyle').mockReturnValue({
			transform: 'none'
		} as CSSStyleDeclaration);

		await act(async () => {
			fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' });
			await Promise.resolve();
			await Promise.resolve();
			flushRaf();
			flushRaf();
		});

		expect(screen.getByTestId('thumb-1')).toHaveAttribute('data-active');
		expect(link!.anim.cancel).toHaveBeenCalled();
		expect(elementAnimate).toHaveBeenCalled();
		expect(scrubPlay).toHaveBeenCalled();
	});

	it('tablist arrow keys scrub the strip', async () => {
		enableScrollTimeline();

		const scrubPlay = vi.fn();
		const elementAnimate = vi.fn(() => {
			const anim = {
				pause: vi.fn(),
				play: scrubPlay,
				cancel: vi.fn(),
				commitStyles: vi.fn(),
				finished: Promise.resolve(),
				currentTime: 0
			};
			return anim as unknown as Animation;
		});
		Object.defineProperty(HTMLElement.prototype, 'animate', {
			configurable: true,
			writable: true,
			value: elementAnimate
		});

		render(StripGallery, { count: 5 });
		const slides = screen.getByTestId('slides');
		setupSlidesGeometry(slides, 5);
		const root = screen.getByTestId('thumbnail-strip');
		const track = screen.getByTestId('thumbnail-strip-track');
		setupThumbnailStripRoot(root);
		setupThumbGeometry(track, 5);
		endScroll(slides);

		vi.spyOn(window, 'getComputedStyle').mockReturnValue({
			transform: 'none'
		} as CSSStyleDeclaration);

		await act(async () => {
			fireEvent.keyDown(track, { key: 'ArrowRight' });
			await Promise.resolve();
			await Promise.resolve();
			flushRaf();
			flushRaf();
		});

		expect(screen.getByTestId('thumb-1')).toHaveAttribute('data-active');
		expect(elementAnimate).toHaveBeenCalled();
		expect(scrubPlay).toHaveBeenCalled();
	});

	it('arrow keys focus the next thumb without a focus scroll', () => {
		render(StripGallery, { count: 5 });
		setupSlidesGeometry(screen.getByTestId('slides'), 5);
		const track = screen.getByTestId('thumbnail-strip-track');
		setupThumbnailStripRoot(screen.getByTestId('thumbnail-strip'));
		setupThumbGeometry(track, 5);

		const focus = vi.spyOn(screen.getByTestId('thumb-1'), 'focus');
		fireEvent.keyDown(track, { key: 'ArrowRight' });
		expect(focus).toHaveBeenCalledWith({ preventScroll: true });
	});

	it('Next button scrubs the thumbnail strip', async () => {
		enableScrollTimeline();

		const scrubPlay = vi.fn();
		const elementAnimate = vi.fn(() => {
			const anim = {
				pause: vi.fn(),
				play: scrubPlay,
				cancel: vi.fn(),
				commitStyles: vi.fn(),
				finished: Promise.resolve(),
				currentTime: 0
			};
			return anim as unknown as Animation;
		});
		Object.defineProperty(HTMLElement.prototype, 'animate', {
			configurable: true,
			writable: true,
			value: elementAnimate
		});

		render(StripGallery, { count: 4, label: 'nav scrub test', withNav: true });

		const slides = screen.getByTestId('slides');
		setupSlidesGeometry(slides, 4);
		const root = screen.getByTestId('thumbnail-strip');
		const track = screen.getByTestId('thumbnail-strip-track');
		setupThumbnailStripRoot(root);
		setupThumbGeometry(track, 4);
		endScroll(slides);

		vi.spyOn(window, 'getComputedStyle').mockReturnValue({
			transform: 'none'
		} as CSSStyleDeclaration);

		await act(async () => {
			fireEvent.click(screen.getByTestId('next'));
			await Promise.resolve();
			await Promise.resolve();
			flushRaf();
			flushRaf();
		});

		expect(screen.getByTestId('thumb-1')).toHaveAttribute('data-active');
		expect(elementAnimate).toHaveBeenCalled();
		expect(scrubPlay).toHaveBeenCalled();
	});

	it('wrapSelectCommit can wrap the active-index commit', async () => {
		const wrapSelectCommit = vi.fn((commit: () => void) => {
			commit();
		});

		render(StripGallery, {
			count: 3,
			label: 'wrap test',
			wrapSelectCommit
		});

		const slides = screen.getByTestId('slides');
		setupSlidesGeometry(slides, 3);
		const track = screen.getByTestId('thumbnail-strip-track');
		setupThumbGeometry(track, 3);
		endScroll(slides);

		fireEvent.click(screen.getByTestId('thumb-2'));
		expect(wrapSelectCommit).toHaveBeenCalledWith(expect.any(Function), expect.any(HTMLElement), 2);
		expect(screen.getByTestId('thumb-2')).toHaveAttribute('data-active');
	});

	it('thumbnail click commits without a Slides view transition', async () => {
		const startViewTransition = vi.fn((cb: () => void) => {
			cb();
			return { finished: Promise.resolve() };
		});

		render(StripGallery, { count: 3, label: 'no vt select test' });

		const slides = screen.getByTestId('slides');
		Object.defineProperty(slides, 'startViewTransition', {
			configurable: true,
			value: startViewTransition
		});
		setupSlidesGeometry(slides, 3);
		const track = screen.getByTestId('thumbnail-strip-track');
		setupThumbGeometry(track, 3);
		endScroll(slides);

		fireEvent.click(screen.getByTestId('thumb-2'));
		expect(startViewTransition).not.toHaveBeenCalled();
		expect(screen.getByTestId('thumb-2')).toHaveAttribute('data-active');
	});

	it('drops thumb navigation while a user scroll/fling is locked', async () => {
		render(StripGallery, { count: 5 });
		const slides = screen.getByTestId('slides');
		setupSlidesGeometry(slides, 5);
		const track = screen.getByTestId('thumbnail-strip-track');
		setupThumbGeometry(track, 5);

		swipeTo(slides, 1);
		expect(screen.getByTestId('thumb-1')).toHaveAttribute('data-active');

		fireEvent.click(screen.getByTestId('thumb-4'));
		expect(screen.getByTestId('thumb-1')).toHaveAttribute('data-active');
		expect(screen.getByTestId('thumb-4')).not.toHaveAttribute('data-active');

		endScroll(slides);
		await act(async () => {
			fireEvent.click(screen.getByTestId('thumb-4'));
			await Promise.resolve();
		});
		expect(screen.getByTestId('thumb-4')).toHaveAttribute('data-active');
	});
});

// ---------------------------------------------------------------------------
// Reading direction
// ---------------------------------------------------------------------------

/**
 * Travels are inline distances, so they stay identical between directions — the
 * mirroring lives entirely in the sign of the physical `translateX` that pulls
 * the active thumb onto the midline. These assert both halves: index order is
 * unchanged, and the track moves the opposite way.
 */
describe.each<[TextDirection, 1 | -1]>([
	['ltr', -1],
	['rtl', 1]
])('Lightbox.ThumbnailStrip (dir=%s)', (dir, sign) => {
	function setup(count = 5) {
		render(StripGallery, { count: count, dir: dir });
		const slides = screen.getByTestId('slides');
		setupSlidesGeometry(slides, count, dir);
		const root = screen.getByTestId('thumbnail-strip');
		const track = screen.getByTestId('thumbnail-strip-track');
		setupThumbnailStripRoot(root);
		setupThumbGeometry(track, count, undefined, dir);
		return { slides, track };
	}

	it('centers the active thumb as Slides scrolls', () => {
		const { slides, track } = setup();

		expect(readTranslateX(track)).toBe(0);

		swipeTo(slides, 1, dir);
		expect(readTranslateX(track)).toBeCloseTo(sign * THUMB_STEP, 5);

		swipeTo(slides, 4, dir);
		expect(readTranslateX(track)).toBeCloseTo(sign * 4 * THUMB_STEP, 5);

		swipeTo(slides, 0, dir);
		expect(readTranslateX(track)).toBeCloseTo(0, 5);
	});

	it('pads both ends so the first and last thumb reach the midline', () => {
		const { track } = setup();
		// (320 − 40) / 2 on each side, expressed logically.
		expect(track.style.paddingInlineStart).toBe('140px');
		expect(track.style.paddingInlineEnd).toBe('140px');
	});

	it('publishes the end travel as a physical transform distance', () => {
		const { track } = setup();
		expect(track.style.getPropertyValue('--lightbox-thumbnail-strip-travel')).toBe(
			`${sign * 4 * THUMB_STEP}px`
		);
	});

	it('builds ScrollTimeline keyframes on the logical axis', () => {
		enableScrollTimeline();
		const { slides, track } = setup();

		const link = linkCalls[linkCalls.length - 1];
		expect(link).toBeTruthy();
		expect(link!.target).toBe(track);
		expect(link!.timeline.source).toBe(slides);
		expect(link!.timeline.axis).toBe('inline');
		expect(link!.keyframes[0]).toMatchObject({ transform: 'translate3d(0px, 0, 0)' });
		expect(link!.keyframes[1]).toMatchObject({
			transform: `translate3d(${sign * 4 * THUMB_STEP}px, 0, 0)`
		});
	});

	it('scrubs to the thumbnail a click selects', async () => {
		const scrubKeyframes: Keyframe[][] = [];
		const elementAnimate = vi.fn((keyframes: Keyframe[]) => {
			scrubKeyframes.push(keyframes);
			return {
				pause: vi.fn(),
				play: vi.fn(),
				cancel: vi.fn(),
				commitStyles: vi.fn(),
				finished: Promise.resolve(),
				currentTime: 0
			} as unknown as Animation;
		});
		Object.defineProperty(HTMLElement.prototype, 'animate', {
			configurable: true,
			writable: true,
			value: elementAnimate
		});

		setup();

		await act(async () => {
			fireEvent.click(screen.getByTestId('thumb-3'));
			await Promise.resolve();
		});

		const scrub = scrubKeyframes[scrubKeyframes.length - 1];
		expect(scrub).toBeTruthy();
		// Starts where the track already sits, lands on the mirrored destination.
		expect(scrub![0]).toMatchObject({ transform: 'translate3d(0px, 0, 0)' });
		expect(scrub![1]).toMatchObject({
			transform: `translate3d(${sign * 3 * THUMB_STEP}px, 0, 0)`
		});
	});
});
