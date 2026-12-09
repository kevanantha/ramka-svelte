// Port of ramka's `lightbox-virtual-slides.test.tsx`. The React `VirtualGallery`
// is `fixtures/virtual-slides/VirtualGallery.svelte`; its `ids = IDS` default
// is passed explicitly here.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createHandle } from '../../lib/lightbox';
import type { TextDirection } from '../../lib/lightbox/lightbox-direction';
import VirtualGallery from './fixtures/virtual-slides/VirtualGallery.svelte';
import { subscribeLightboxHandle } from './fixtures/keyed/keyed-state.svelte';
import {
	SLIDE_TEST_WIDTH as WIDTH,
	endScroll,
	flushRaf,
	flushResizeObservers,
	inlineToPhysicalScroll,
	installSlidesLayoutMocks,
	resetSlidesLayoutMocks,
	swipeTo
} from './slides-test-utils';
import { act, fireEvent, render, screen } from './test-utils';

const COUNT = 1000;
const IDS = Array.from({ length: COUNT }, (_, i) => `photo-${i}`);

// An RTL flex row lays slide 0 at the right edge and the rest leftward.
let layoutDir: TextDirection = 'ltr';

beforeEach(() => {
	layoutDir = 'ltr';
	installSlidesLayoutMocks();
	vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (
		this: HTMLElement
	) {
		const index = this.dataset.slideIndex;
		if (index === undefined) return 0;
		return (layoutDir === 'rtl' ? -Number(index) : Number(index)) * WIDTH;
	});
	vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
		this: HTMLElement
	) {
		return this.dataset.slideIndex === undefined ? 0 : WIDTH;
	});
	if (!Element.prototype.getAnimations) {
		Element.prototype.getAnimations = vi.fn(() => []);
	} else {
		vi.spyOn(Element.prototype, 'getAnimations').mockReturnValue([]);
	}
});

afterEach(() => {
	resetSlidesLayoutMocks();
	vi.restoreAllMocks();
});

function setupViewport() {
	const viewport = screen.getByTestId('slides');
	let scrollLeft = viewport.scrollLeft;
	Object.defineProperty(viewport, 'clientWidth', { configurable: true, get: () => WIDTH });
	Object.defineProperty(viewport, 'clientHeight', { configurable: true, get: () => WIDTH });
	Object.defineProperty(viewport, 'scrollWidth', { configurable: true, get: () => WIDTH * COUNT });
	Object.defineProperty(viewport, 'scrollLeft', {
		configurable: true,
		get: () => scrollLeft,
		set: (value: number) => {
			scrollLeft = value;
		}
	});
	flushResizeObservers();
	return viewport;
}

function mountedSlideIndexes(): number[] {
	return Array.from(document.querySelectorAll<HTMLElement>('[data-ramka-slide]'), (slide) =>
		Number(slide.dataset.slideIndex)
	);
}

function spacerWidths(): string[] {
	return Array.from(screen.getByTestId('slides').children)
		.filter((child) => !(child as HTMLElement).hasAttribute('data-ramka-slide'))
		.map((child) => (child as HTMLElement).style.width);
}

describe('Lightbox.VirtualSlides', () => {
	it('mounts only the window around the active slide, with spacers for the rest', () => {
		render(VirtualGallery, { ids: IDS, defaultValue: 'photo-500' });
		expect(mountedSlideIndexes()).toEqual([497, 498, 499, 500, 501, 502, 503]);
		const [leading, trailing] = spacerWidths();
		expect(leading).toContain('497 *');
		expect(trailing).toContain('496 *');
	});

	it('drops the leading spacer at the start of the gallery', () => {
		render(VirtualGallery, { ids: IDS, defaultValue: 'photo-0' });
		expect(mountedSlideIndexes()).toEqual([0, 1, 2, 3]);
		expect(spacerWidths()).toHaveLength(1);
		expect(spacerWidths()[0]).toContain('996 *');
	});

	it('counts the whole gallery, not the mounted window', () => {
		render(VirtualGallery, { ids: IDS, defaultValue: 'photo-998' });
		expect(screen.getByTestId('counter').textContent).toContain('/ 1000');
		expect(screen.getByTestId('next')).not.toBeDisabled();
	});

	it('scrolls to the active slide on open', () => {
		render(VirtualGallery, { ids: IDS, defaultValue: 'photo-500' });
		const viewport = setupViewport();
		expect(viewport.scrollLeft).toBe(500 * WIDTH);
	});

	it('jumps to the last slide with End and mounts the window there', () => {
		const onValueChange = vi.fn();
		render(VirtualGallery, { ids: IDS, defaultValue: 'photo-0', onValueChange });
		const viewport = setupViewport();
		act(() => {
			fireEvent.keyDown(screen.getByTestId('content'), { key: 'End' });
			flushRaf();
		});
		expect(viewport.scrollLeft).toBe(999 * WIDTH);
		expect(mountedSlideIndexes()).toEqual([996, 997, 998, 999]);
		expect(onValueChange).toHaveBeenLastCalledWith(
			'photo-999',
			expect.objectContaining({ index: 999 })
		);
		expect(screen.getByTestId('item-photo-999')).toHaveAttribute('data-active');
	});

	it('recentres the window after a swipe', () => {
		render(VirtualGallery, { ids: IDS, defaultValue: 'photo-500' });
		const viewport = setupViewport();
		swipeTo(viewport, 501);
		endScroll(viewport);
		expect(screen.getByTestId('item-photo-501')).toHaveAttribute('data-active');
		expect(mountedSlideIndexes()).toEqual([498, 499, 500, 501, 502, 503, 504]);
		expect(viewport.scrollLeft).toBe(501 * WIDTH);
	});

	it('navigates with Next and Previous', () => {
		render(VirtualGallery, { ids: IDS, defaultValue: 'photo-500' });
		const viewport = setupViewport();
		act(() => {
			fireEvent.click(screen.getByTestId('next'));
			flushRaf();
		});
		expect(screen.getByTestId('item-photo-501')).toHaveAttribute('data-active');
		expect(viewport.scrollLeft).toBe(501 * WIDTH);
		for (let i = 0; i < 2; i += 1) {
			act(() => {
				fireEvent.click(screen.getByTestId('previous'));
				flushRaf();
			});
		}
		expect(screen.getByTestId('item-photo-499')).toHaveAttribute('data-active');
		expect(viewport.scrollLeft).toBe(499 * WIDTH);
	});

	// Not in ramka's suite: nothing there reaches `resolveSlideElement`, so a
	// lookup that ignored the window start passed all 18 of its tests.
	it('repaints the slide a jump landed on, which sits at a different DOM position', () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		try {
			render(VirtualGallery, { ids: IDS, defaultValue: 'photo-500' });
			setupViewport();
			// The WebKit repaint hides the slide and reads its `offsetWidth`.
			const repainted: (string | undefined)[] = [];
			vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
				this: HTMLElement
			) {
				if (this.style.visibility === 'hidden') repainted.push(this.dataset.slideIndex);
				return this.dataset.slideIndex === undefined ? 0 : WIDTH;
			});
			act(() => {
				fireEvent.click(screen.getByTestId('next'));
				flushRaf();
			});
			act(() => flushRaf());
			act(() => {
				vi.advanceTimersByTime(1000);
			});
			expect(repainted).toEqual(['501']);
			expect(screen.getByTestId('slide-photo-501').style.visibility).toBe('');
		} finally {
			vi.useRealTimers();
		}
	});

	it('wraps with loop', () => {
		render(VirtualGallery, { ids: IDS, defaultValue: 'photo-0', loop: true });
		const viewport = setupViewport();
		act(() => {
			fireEvent.click(screen.getByTestId('previous'));
			flushRaf();
		});
		expect(screen.getByTestId('item-photo-999')).toHaveAttribute('data-active');
		expect(viewport.scrollLeft).toBe(999 * WIDTH);
	});

	it('opens on an item whose slide is not mounted', () => {
		const handle = createHandle();
		const onValueChange = vi.fn();
		render(VirtualGallery, { ids: IDS, defaultOpen: false, handle, onValueChange });
		act(() => handle.open('photo-800'));
		expect(screen.getByTestId('item-photo-800')).toHaveAttribute('data-active');
		expect(mountedSlideIndexes()).toEqual([797, 798, 799, 800, 801, 802, 803]);
		expect(onValueChange).toHaveBeenLastCalledWith(
			'photo-800',
			expect.objectContaining({ index: 800 })
		);
	});

	it('opens from a trigger whose slide is not mounted', () => {
		render(VirtualGallery, { ids: IDS, defaultOpen: false, triggers: ['photo-0', 'photo-640'] });
		fireEvent.click(screen.getByTestId('trigger-photo-640'));
		expect(screen.getByTestId('item-photo-640')).toHaveAttribute('data-active');
		expect(screen.getByTestId('trigger-photo-640')).toHaveAttribute('aria-expanded', 'true');
	});

	it('goes to an item whose slide is not mounted', () => {
		const handle = createHandle();
		render(VirtualGallery, { ids: IDS, defaultValue: 'photo-0', handle });
		const viewport = setupViewport();
		act(() => {
			handle.goTo('photo-420');
			flushRaf();
		});
		expect(screen.getByTestId('item-photo-420')).toHaveAttribute('data-active');
		expect(viewport.scrollLeft).toBe(420 * WIDTH);
	});

	it('marks the trigger of an unmounted slide active once it is the current item', () => {
		const handle = createHandle();
		render(VirtualGallery, {
			ids: IDS,
			defaultValue: 'photo-0',
			handle,
			triggers: ['photo-0', 'photo-900']
		});
		setupViewport();
		expect(screen.getByTestId('trigger-photo-900')).not.toHaveAttribute('data-active');
		act(() => {
			handle.goTo('photo-900');
			flushRaf();
		});
		expect(screen.getByTestId('trigger-photo-900')).toHaveAttribute('data-active');
		expect(screen.getByTestId('trigger-photo-900')).not.toHaveAttribute('data-popup-open');
	});

	// Not in ramka's suite. Every Trigger of the page reads the item registry
	// while open, so a window shift that notified them re-rendered all of them
	// (the issue #4 steps that took ~790 ms on a 1,500-photo page).
	it('shifts the window without re-rendering triggers', () => {
		const handle = createHandle();
		render(VirtualGallery, { ids: IDS, defaultValue: 'photo-500', handle, triggers: ['photo-0'] });
		setupViewport();
		const notify = vi.fn();
		const unsubscribe = subscribeLightboxHandle(handle, notify);
		for (let i = 0; i < 3; i += 1) {
			act(() => {
				fireEvent.click(screen.getByTestId('next'));
				flushRaf();
			});
		}
		expect(mountedSlideIndexes()).toEqual([500, 501, 502, 503, 504, 505, 506]);
		expect(notify).not.toHaveBeenCalled();
		unsubscribe();
	});

	it('warns without itemIds on Root', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		render(VirtualGallery, { ids: null });
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('needs `itemIds` on Lightbox.Root'));
		expect(mountedSlideIndexes()).toEqual([]);
	});
});

describe('Lightbox.VirtualSlides (dir=rtl)', () => {
	const physical = (index: number) => inlineToPhysicalScroll(index * WIDTH, 'rtl');

	beforeEach(() => {
		layoutDir = 'rtl';
	});

	it('opens deep into the gallery at the mirrored scroll position', () => {
		render(VirtualGallery, { ids: IDS, dir: 'rtl', defaultValue: 'photo-500' });
		const viewport = setupViewport();
		expect(viewport.scrollLeft).toBe(physical(500));
		expect(mountedSlideIndexes()).toEqual([497, 498, 499, 500, 501, 502, 503]);
	});

	it('derives the active slide from a swipe and recentres the window', () => {
		render(VirtualGallery, { ids: IDS, dir: 'rtl', defaultValue: 'photo-500' });
		const viewport = setupViewport();
		swipeTo(viewport, 501, WIDTH, 'rtl');
		endScroll(viewport);
		expect(screen.getByTestId('item-photo-501')).toHaveAttribute('data-active');
		expect(mountedSlideIndexes()).toEqual([498, 499, 500, 501, 502, 503, 504]);
		expect(viewport.scrollLeft).toBe(physical(501));
	});

	it('mirrors the horizontal arrow keys', () => {
		render(VirtualGallery, { ids: IDS, dir: 'rtl', defaultValue: 'photo-500' });
		const viewport = setupViewport();
		act(() => {
			fireEvent.keyDown(screen.getByTestId('content'), { key: 'ArrowLeft' });
			flushRaf();
		});
		expect(screen.getByTestId('item-photo-501')).toHaveAttribute('data-active');
		expect(viewport.scrollLeft).toBe(physical(501));
		endScroll(viewport);
		act(() => {
			fireEvent.keyDown(screen.getByTestId('content'), { key: 'ArrowRight' });
			flushRaf();
		});
		expect(screen.getByTestId('item-photo-500')).toHaveAttribute('data-active');
		expect(viewport.scrollLeft).toBe(physical(500));
	});

	it('navigates with Next and Previous', () => {
		render(VirtualGallery, { ids: IDS, dir: 'rtl', defaultValue: 'photo-500' });
		const viewport = setupViewport();
		act(() => {
			fireEvent.click(screen.getByTestId('next'));
			flushRaf();
		});
		expect(screen.getByTestId('item-photo-501')).toHaveAttribute('data-active');
		expect(viewport.scrollLeft).toBe(physical(501));
		endScroll(viewport);
		act(() => {
			fireEvent.click(screen.getByTestId('previous'));
			flushRaf();
		});
		expect(screen.getByTestId('item-photo-500')).toHaveAttribute('data-active');
		expect(viewport.scrollLeft).toBe(physical(500));
	});

	it('jumps to the last slide with End', () => {
		render(VirtualGallery, { ids: IDS, dir: 'rtl', defaultValue: 'photo-0' });
		const viewport = setupViewport();
		act(() => {
			fireEvent.keyDown(screen.getByTestId('content'), { key: 'End' });
			flushRaf();
		});
		expect(viewport.scrollLeft).toBe(physical(999));
		expect(mountedSlideIndexes()).toEqual([996, 997, 998, 999]);
	});
});
