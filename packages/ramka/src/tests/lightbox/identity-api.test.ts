// Port of ramka's `identity-api.test.tsx`. The React trees are the fixtures
// under `fixtures/identity/`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createHandle } from '../../lib/lightbox';
import ContentMountGallery from './fixtures/identity/ContentMountGallery.svelte';
import ControlledValue from './fixtures/identity/ControlledValue.svelte';
import CuratedGrid from './fixtures/identity/CuratedGrid.svelte';
import Gallery from './fixtures/identity/IdentityGallery.svelte';
import { installSlidesLayoutMocks, resetSlidesLayoutMocks } from './slides-test-utils';
import { act, cleanup, fireEvent, render, screen } from './test-utils';

/*
 * The active item is named by `itemId`, not by position: `value`,
 * `defaultValue`, `onValueChange` and the handle all speak ids, so the
 * open item survives items being added in front of it.
 */

beforeEach(() => {
	installSlidesLayoutMocks();
	if (!Element.prototype.getAnimations) {
		Element.prototype.getAnimations = vi.fn(() => []);
	}
});

afterEach(() => {
	cleanup();
	resetSlidesLayoutMocks();
	vi.restoreAllMocks();
});

describe('identity-first value', () => {
	it('opens at the item named by defaultValue', () => {
		render(Gallery, { ids: ['a', 'b', 'c'], defaultOpen: true, defaultValue: 'c' });
		expect(screen.getByTestId('item-c')).toHaveAttribute('data-active');
		expect(screen.getByTestId('counter')).toHaveTextContent('3 / 3');
	});

	it('reports the itemId and its index on navigation', () => {
		const onValueChange = vi.fn();
		render(Gallery, {
			ids: ['a', 'b', 'c'],
			defaultOpen: true,
			defaultValue: 'a',
			onValueChange
		});
		fireEvent.click(screen.getByTestId('next'));
		expect(onValueChange).toHaveBeenCalledTimes(1);
		expect(onValueChange).toHaveBeenCalledWith('b', expect.objectContaining({ index: 1 }));
	});

	it('does not report opening at the item that is already active', () => {
		const onValueChange = vi.fn();
		render(Gallery, { ids: ['a', 'b', 'c'], defaultValue: 'b', onValueChange });
		fireEvent.click(screen.getByTestId('t-b'));
		expect(screen.getByTestId('item-b')).toHaveAttribute('data-active');
		expect(onValueChange).not.toHaveBeenCalled();
	});

	it('follows a controlled value by id', () => {
		render(ControlledValue);
		expect(screen.getByTestId('item-a')).toHaveAttribute('data-active');
		fireEvent.click(screen.getByTestId('pick-c'));
		expect(screen.getByTestId('item-c')).toHaveAttribute('data-active');
		fireEvent.click(screen.getByTestId('next'));
		// Wraps only with loop; without it Next is disabled at the end, so stay on c.
		expect(screen.getByTestId('item-c')).toHaveAttribute('data-active');
	});

	it('keeps the open item when items are prepended in front of it', async () => {
		const onValueChange = vi.fn();
		const { rerender } = render(Gallery, {
			ids: ['a', 'b', 'c'],
			defaultOpen: true,
			defaultValue: 'b',
			onValueChange
		});
		expect(screen.getByTestId('item-b')).toHaveAttribute('data-active');

		await rerender({
			ids: ['new1', 'new2', 'a', 'b', 'c'],
			defaultOpen: true,
			defaultValue: 'b',
			onValueChange
		});

		expect(screen.getByTestId('item-b')).toHaveAttribute('data-active');
		expect(screen.getByTestId('item-a')).not.toHaveAttribute('data-active');
		expect(screen.getByTestId('counter')).toHaveTextContent('4 / 5');
		expect(onValueChange).not.toHaveBeenCalled();
	});

	it('keeps a controlled item when items are prepended in front of it', async () => {
		const { rerender } = render(Gallery, { ids: ['a', 'b'], defaultOpen: true, value: 'b' });
		await rerender({ ids: ['z', 'a', 'b'], defaultOpen: true, value: 'b' });
		expect(screen.getByTestId('item-b')).toHaveAttribute('data-active');
		expect(screen.getByTestId('counter')).toHaveTextContent('3 / 3');
	});

	it('warns when value names no mounted item', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		render(Gallery, { ids: ['a', 'b'], defaultOpen: true, value: 'nope' });
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('value "nope" does not match'));
	});

	it('warns when defaultValue names no mounted item', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		render(Gallery, { ids: ['a', 'b'], defaultOpen: true, defaultValue: 'nope' });
		// Svelte: there is no `defaultValue` prop — an unbound `value` is the
		// initial value, so the warning names `value`.
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('value "nope" does not match'));
	});
});

describe('opening by itemId', () => {
	it('mounts slide content only around the opened item, never around the previous index', () => {
		const ids = Array.from({ length: 20 }, (_, i) => `p${i}`);
		const contentMounts = new Set<string>();
		render(ContentMountGallery, { ids, onContentMount: (id) => contentMounts.add(id) });

		fireEvent.click(screen.getByTestId('t-p10'));

		expect(screen.getByTestId('item-p10')).toHaveAttribute('data-active');
		expect(contentMounts.has('p10')).toBe(true);
		expect(contentMounts.has('p0')).toBe(false);
	});
});

describe('identity-first handle', () => {
	it('open(itemId) and goTo(itemId) address items by id', () => {
		const handle = createHandle();
		const onValueChange = vi.fn();
		render(Gallery, { ids: ['a', 'b', 'c'], handle, onValueChange });

		act(() => handle.open('b'));
		expect(screen.getByTestId('item-b')).toHaveAttribute('data-active');
		expect(onValueChange).toHaveBeenLastCalledWith(
			'b',
			expect.objectContaining({ index: 1, source: 'imperative' })
		);

		act(() => handle.goTo('c'));
		expect(screen.getByTestId('item-c')).toHaveAttribute('data-active');
	});

	it('goTo an unknown id warns and stays put', () => {
		const handle = createHandle();
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		render(Gallery, { ids: ['a', 'b'], handle, defaultOpen: true, defaultValue: 'a' });
		act(() => handle.goTo('zzz'));
		expect(warn).toHaveBeenCalledWith(
			expect.stringContaining('no mounted Lightbox.Item has itemId "zzz"')
		);
		expect(screen.getByTestId('item-a')).toHaveAttribute('data-active');
	});

	it('a trigger click reports source "trigger"', () => {
		const onValueChange = vi.fn();
		render(Gallery, { ids: ['a', 'b', 'c'], onValueChange });
		fireEvent.click(screen.getByTestId('t-c'));
		expect(onValueChange).toHaveBeenCalledWith(
			'c',
			expect.objectContaining({ index: 2, source: 'trigger' })
		);
	});
});

describe('overflowItemIds in a per-gallery Root', () => {
	// A curated "Show all photos" grid: five photos chosen out of order, and the
	// +N tile stands in for the photos the grid doesn't show.
	it('the +N tile stands in for the photos the grid does not show', () => {
		render(CuratedGrid);
		fireEvent.click(screen.getByTestId('t-p0'));
		expect(screen.getByTestId('item-p0')).toHaveAttribute('data-active');
		expect(screen.getByTestId('t-p0')).toHaveAttribute('data-morph-target');

		// p1 has no tile of its own: the +N tile is its close target.
		fireEvent.click(screen.getByTestId('next'));
		expect(screen.getByTestId('item-p1')).toHaveAttribute('data-active');
		expect(screen.getByTestId('t-more')).toHaveAttribute('data-morph-target');
		expect(screen.getByTestId('t-p0')).not.toHaveAttribute('data-morph-target');
	});
});
