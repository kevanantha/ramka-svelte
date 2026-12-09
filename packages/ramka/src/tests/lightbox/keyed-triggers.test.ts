// Port of ramka's `keyed-triggers.test.tsx`. The React trees are the fixtures
// under `fixtures/keyed/`; `KeyedFeed` is upstream's `MessageTiles` rows plus
// its `Viewer`.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { getLightboxPayload } from '../../lib';
import * as Lightbox from '../../lib/lightbox';
import { createHandle, type LightboxHandle, type LightboxTriggerProps } from '../../lib/lightbox';
import { resetVtInputGuardForTesting } from '../../lib/lightbox/vt-input-guard';
import Gallery from './fixtures/Gallery.svelte';
import DuplicateItems from './fixtures/keyed/DuplicateItems.svelte';
import KeyedFeed from './fixtures/keyed/KeyedFeed.svelte';
import LooseTrigger from './fixtures/keyed/LooseTrigger.svelte';
import MessageTiles from './fixtures/keyed/MessageTiles.svelte';
import Orphan from './fixtures/keyed/Orphan.svelte';
import WrappedFeed from './fixtures/keyed/WrappedFeed.svelte';
import { createToggle, subscribeLightboxHandle } from './fixtures/keyed/keyed-state.svelte';
import type { FeedRow, Message, Payload } from './fixtures/keyed/keyed-types';
import { flushRaf, installSlidesLayoutMocks, resetSlidesLayoutMocks } from './slides-test-utils';
import { act, cleanup, fireEvent, render, screen } from './test-utils';

/*
 * One Root serving many galleries (a chat feed): every message's images are
 * keyed Triggers on one handle, and the viewer renders whichever message's
 * images the opening Trigger's payload names. Indexes collide across messages
 * on purpose — message A's first image and message B's first image are both
 * index 0 — which is exactly what the `itemId` join has to keep apart.
 */

const MORPH = 'lightbox-morph';

function morphNameOf(el: Element | null): string {
	return (el as HTMLElement | null)?.style.getPropertyValue('view-transition-name') ?? '';
}

// A close's reveal wait starts once the morph runtime chunk resolves, so let
// promises settle between frames.
async function settleRevealWait(handle: LightboxHandle<Payload>, maxFrames: number) {
	for (let i = 0; i < maxFrames && handle.isOpen; i += 1) {
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 0));
			flushRaf();
		});
	}
}

function mockViewTransitionAPI() {
	const startViewTransition = vi.fn((callback: () => void) => {
		callback();
		return { finished: new Promise<void>(() => {}) };
	});
	Object.defineProperty(document, 'startViewTransition', {
		value: startViewTransition,
		writable: true,
		configurable: true
	});
	return startViewTransition;
}

let originalRect: PropertyDescriptor | undefined;

beforeAll(async () => {
	const { loadMorphRuntime } = await import('../../lib/lightbox/lightbox-morph-loader');
	await loadMorphRuntime();
});

beforeEach(() => {
	installSlidesLayoutMocks();
	if (!Element.prototype.getAnimations) {
		Element.prototype.getAnimations = vi.fn(() => []);
	}
	if (!Element.prototype.scrollIntoView) {
		Element.prototype.scrollIntoView = vi.fn();
	}
	// jsdom has no layout: give every element a box so both morph ends resolve.
	originalRect = Object.getOwnPropertyDescriptor(Element.prototype, 'getBoundingClientRect');
	Object.defineProperty(Element.prototype, 'getBoundingClientRect', {
		value: () => ({
			width: 100,
			height: 100,
			top: 0,
			left: 0,
			right: 100,
			bottom: 100,
			x: 0,
			y: 0,
			toJSON() {}
		}),
		writable: true,
		configurable: true
	});
	mockViewTransitionAPI();
});

afterEach(() => {
	cleanup();
	if (originalRect) Object.defineProperty(Element.prototype, 'getBoundingClientRect', originalRect);
	delete (document as unknown as Record<string, unknown>).startViewTransition;
	for (const attr of [...document.documentElement.attributes]) {
		if (attr.name.startsWith('data-ramka')) document.documentElement.removeAttribute(attr.name);
	}
	document.documentElement.removeAttribute('style');
	resetVtInputGuardForTesting();
	resetSlidesLayoutMocks();
	vi.restoreAllMocks();
});

const renderCounts = new Map<string, number>();
const countRender = (src: string) => renderCounts.set(src, (renderCounts.get(src) ?? 0) + 1);

const messageA: Message = { id: 'A', images: ['a0', 'a1', 'a2'] };
const messageB: Message = { id: 'B', images: ['b0', 'b1', 'b2'] };

function hiddenTriggers() {
	return [...document.querySelectorAll('[data-morph-target]')].map((el) =>
		el.getAttribute('data-testid')
	);
}

/** Upstream's `<MessageTiles … />` rows, one per message. */
const tiles = (...messages: Message[]): FeedRow[] => messages.map((message) => ({ message }));

/** Upstream's `VirtualRow`: `setMounted(false)` unmounts the message's tiles. */
function virtualRow(message: Message) {
	const row = createToggle(true);
	return {
		rows: [{ message, row }] satisfies FeedRow[],
		setMounted: (mounted: boolean) => (row.value = mounted)
	};
}

// Compile-time only: the Trigger props union. `Trigger(internals, props)` is
// how a `.ts` file type-checks the props of a (generic) Svelte component the
// way JSX does upstream.
export function triggerPropTypeChecks(handle: LightboxHandle<Payload>, untyped: LightboxHandle) {
	const Trigger = Lightbox.Trigger;
	const internals = null as unknown as Parameters<typeof Trigger>[0];
	Trigger(internals, { itemId: 'a' });
	Trigger(internals, { itemId: 'a', overflowItemIds: ['b'] });
	Trigger(internals, { handle, itemId: 'a', payload: { messageId: 'A' } });
	Trigger(internals, { handle: untyped, itemId: 'a' });
	// @ts-expect-error a Trigger needs an `itemId`
	Trigger(internals, {});
	// @ts-expect-error `index` is not a Trigger prop
	Trigger(internals, { index: 0, itemId: 'a' });
	// @ts-expect-error `overflowItemIds` needs `itemId`
	Trigger(internals, { overflowItemIds: ['b'] });
	// @ts-expect-error a typed handle requires `payload`
	Trigger(internals, { handle, itemId: 'a' });
	// @ts-expect-error `payload` must match the handle's type
	Trigger(internals, { handle, itemId: 'a', payload: { other: 1 } });
	// The exported props type says the same about `payload`.
	const typed: LightboxTriggerProps<Payload> = { handle, itemId: 'a', payload: { messageId: 'A' } };
	// @ts-expect-error a typed handle requires `payload`
	const missing: LightboxTriggerProps<Payload> = { handle, itemId: 'a' };
	return [typed, missing];
}

// Compile-time only: handle, payload reader and Root typing.
export function apiTypeChecks(handle: LightboxHandle<Payload>) {
	const plain: LightboxHandle = handle;
	handle.open('a', { payload: { messageId: 'A' } });
	handle.goTo('a');
	// @ts-expect-error open takes an itemId, not an index
	handle.open(0);
	// @ts-expect-error goTo takes an itemId, not an index
	handle.goTo(1);
	// @ts-expect-error open's payload must match the handle's type
	handle.open('a', { payload: { other: 1 } });
	const payload: Payload | undefined = getLightboxPayload<Payload>().current;
	const Root = Lightbox.Root;
	const internals = null as unknown as Parameters<typeof Root>[0];
	Root(internals, { handle: plain, scrollTriggerIntoView: { type: 'onClose', reveal: () => {} } });
	Root(internals, { handle, scrollTriggerIntoView: [{ type: 'onChange', reveal: () => false }] });
	Root(internals, {
		handle,
		scrollTriggerIntoView: {
			type: 'onClose',
			reveal: ({ payload }) => Promise.resolve(payload?.messageId)
		}
	});
	// @ts-expect-error reveal returns void, false, or a Promise
	Root(internals, { handle, scrollTriggerIntoView: { type: 'onClose', reveal: () => true } });
	return payload;
}

describe('keyed triggers (one Root, many galleries)', () => {
	it('renders the opening trigger payload and opens at its item', () => {
		const handle = createHandle<Payload>();
		const onPayload = vi.fn();
		render(KeyedFeed, {
			handle,
			rows: tiles(messageA, messageB),
			messages: [messageA, messageB],
			onPayload
		});

		fireEvent.click(screen.getByTestId('t-b1'));

		expect(onPayload).toHaveBeenLastCalledWith({ messageId: 'B' });
		expect(screen.getByTestId('item-b1')).toHaveAttribute('data-active');
		expect(screen.queryByTestId('item-a1')).toBeNull();
	});

	it('hides only the opening gallery trigger, never a same-index trigger in another gallery', () => {
		const handle = createHandle<Payload>();
		render(KeyedFeed, { handle, rows: tiles(messageA, messageB), messages: [messageA, messageB] });

		fireEvent.click(screen.getByTestId('t-b0'));
		expect(hiddenTriggers()).toEqual(['t-b0']);

		act(() => handle.goTo('b1'));
		expect(hiddenTriggers()).toEqual(['t-b1']);
	});

	it('marks only the origin trigger as expanded and controlling the dialog', () => {
		const handle = createHandle<Payload>();
		render(KeyedFeed, { handle, rows: tiles(messageA, messageB), messages: [messageA, messageB] });

		fireEvent.click(screen.getByTestId('t-b0'));
		const contentId = screen.getByTestId('content').id;
		expect(screen.getByTestId('t-b0')).toHaveAttribute('aria-expanded', 'true');
		expect(screen.getByTestId('t-b0')).toHaveAttribute('aria-controls', contentId);
		expect(screen.getByTestId('t-a0')).toHaveAttribute('aria-expanded', 'false');
		expect(screen.getByTestId('t-a0')).not.toHaveAttribute('aria-controls');
	});

	it('morphs from the clicked trigger and resolves its item when the viewer order differs', () => {
		const handle = createHandle<Payload>();
		render(KeyedFeed, {
			handle,
			rows: tiles(messageA, messageB),
			messages: [messageA, messageB],
			reverse: true
		});

		fireEvent.click(screen.getByTestId('t-b0'));

		// Reversed viewer: b0 is the LAST slide, and it is the one opened.
		expect(screen.getByTestId('item-b0')).toHaveAttribute('data-index', '2');
		expect(screen.getByTestId('item-b0')).toHaveAttribute('data-active');
		expect(morphNameOf(screen.getByTestId('item-b0').querySelector('img'))).toBe(MORPH);
	});

	it('closes onto the trigger of the open gallery, not a same-index one elsewhere', () => {
		const handle = createHandle<Payload>();
		render(KeyedFeed, { handle, rows: tiles(messageA, messageB), messages: [messageA, messageB] });

		fireEvent.click(screen.getByTestId('t-a0'));
		act(() => handle.close());

		expect(morphNameOf(screen.getByTestId('t-a0'))).toBe(MORPH);
		expect(morphNameOf(screen.getByTestId('t-b0'))).toBe('');
	});

	it('+N: hidden items close to the nearest tile of their own gallery', () => {
		const handle = createHandle<Payload>();
		const big: Message = { id: 'big', images: ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6'] };
		// Another message whose triggers sit at the same indexes as big's hidden
		// extras (4–6) — the global `closest` search used to pick these.
		const other: Message = { id: 'other', images: ['o0', 'o1', 'o2', 'o3', 'o4', 'o5', 'o6'] };
		render(KeyedFeed, {
			handle,
			rows: [
				{ message: big, visible: 4 },
				{ message: other, visible: 7 }
			],
			messages: [big, other],
			morphTo: 'closest'
		});

		fireEvent.click(screen.getByTestId('t-p3'));
		expect(screen.getByTestId('t-p3')).toHaveAttribute('data-crossfade', 'both');

		act(() => handle.goTo('p5'));
		expect(screen.getByTestId('item-p5')).toHaveAttribute('data-active');
		expect(hiddenTriggers()).toEqual(['t-p3']);

		act(() => handle.close());
		expect(morphNameOf(screen.getByTestId('t-p3'))).toBe(MORPH);
		expect(morphNameOf(screen.getByTestId('t-o5'))).toBe('');
	});

	it('+N with overflowItemIds: one flat gallery across messages closes hidden items onto their tile', () => {
		const handle = createHandle<Payload>();
		const x: Message = { id: 'x', images: ['x0', 'x1', 'x2', 'x3', 'x4', 'x5', 'x6'] };
		const y: Message = { id: 'y', images: ['y0', 'y1'] };
		const all: Message = { id: 'all', images: [...x.images, ...y.images] };
		render(KeyedFeed, {
			handle,
			rows: [
				{ kind: 'overflow', message: x, messageId: 'all' },
				{ kind: 'overflow', message: y, messageId: 'all' }
			],
			messages: [all]
		});

		fireEvent.click(screen.getByTestId('t-x3'));
		act(() => handle.goTo('x6'));
		// x6 is hidden behind x's "+3" tile. With `closest` over the flat index
		// it would have picked y0 (one slide away) — the next message.
		expect(hiddenTriggers()).toEqual(['t-x3']);

		act(() => handle.goTo('y0'));
		expect(hiddenTriggers()).toEqual(['t-y0']);

		act(() => handle.goTo('x5'));
		act(() => handle.close());
		expect(morphNameOf(screen.getByTestId('t-x3'))).toBe(MORPH);
		expect(morphNameOf(screen.getByTestId('t-y0'))).toBe('');
	});

	it('re-renders only the triggers whose state changed', () => {
		const handle = createHandle<Payload>();
		const messages = Array.from({ length: 20 }, (_, m) => ({
			id: `m${m}`,
			images: [`m${m}-0`, `m${m}-1`, `m${m}-2`]
		}));
		render(KeyedFeed, { handle, rows: tiles(...messages), messages, onRender: countRender });
		// Every tile counted its first render.
		expect(renderCounts.size).toBe(60);
		renderCounts.clear();

		fireEvent.click(screen.getByTestId('t-m7-1'));
		act(() => handle.goTo('m7-2'));

		// Only the opener and the newly active tile flip state; the other 58,
		// including the rest of the open message, never render.
		expect([...renderCounts.keys()].sort()).toEqual(['m7-1', 'm7-2']);
		expect(screen.getByTestId('t-m7-1')).toHaveAttribute('data-popup-open');
		expect(screen.getByTestId('t-m7-2')).toHaveAttribute('data-active');
		expect(screen.getByTestId('t-m7-2')).not.toHaveAttribute('data-popup-open');
		expect(screen.getByTestId('t-m7-0')).not.toHaveAttribute('data-popup-open');
	});

	it('asks to reveal an unmounted trigger before closing, then morphs onto it', async () => {
		const handle = createHandle<Payload>();
		const { rows, setMounted } = virtualRow(messageB);
		const reveal = vi.fn(() => {
			setMounted(true);
		});
		render(KeyedFeed, {
			handle,
			rows,
			messages: [messageB],
			scrollTriggerIntoView: { type: 'onClose', reveal }
		});

		fireEvent.click(screen.getByTestId('t-b1'));
		// The row scrolls out of the virtualized list while the viewer is open.
		act(() => setMounted(false));
		act(() => handle.close());

		expect(reveal).toHaveBeenCalledWith({
			itemId: 'b1',
			index: 1,
			payload: { messageId: 'B' },
			reason: 'onClose',
			signal: expect.any(AbortSignal)
		});
		// The close waits for the trigger to register and its rect to settle.
		expect(handle.isOpen).toBe(true);
		await settleRevealWait(handle, 5);

		expect(handle.isOpen).toBe(false);
		expect(morphNameOf(screen.getByTestId('t-b1'))).toBe(MORPH);
	});

	it('closes anyway when a revealed trigger never mounts', async () => {
		const handle = createHandle<Payload>();
		const { rows, setMounted } = virtualRow(messageB);
		const reveal = vi.fn();
		render(KeyedFeed, {
			handle,
			rows,
			messages: [messageB],
			scrollTriggerIntoView: { type: 'onClose', reveal }
		});

		fireEvent.click(screen.getByTestId('t-b1'));
		act(() => setMounted(false));
		act(() => handle.close());
		await settleRevealWait(handle, 10);

		expect(reveal).toHaveBeenCalledOnce();
		expect(handle.isOpen).toBe(false);
	});

	it('opens from handle.open(itemId, { payload }) without a trigger element', () => {
		const handle = createHandle<Payload>();
		render(KeyedFeed, { handle, messages: [messageA, messageB] });

		act(() => handle.open('a2', { payload: { messageId: 'A' } }));

		expect(screen.getByTestId('item-a2')).toHaveAttribute('data-active');
	});

	it('warns when the opened itemId has no item in the payload', () => {
		const handle = createHandle<Payload>();
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		render(KeyedFeed, { handle, messages: [messageA] });

		act(() => handle.open('nope', { payload: { messageId: 'A' } }));

		expect(warn).toHaveBeenCalledWith(expect.stringContaining('itemId "nope"'));
	});

	it('keepMounted: reopening with an equal-content fresh payload lands on the clicked item', () => {
		const handle = createHandle<Payload>();
		render(KeyedFeed, {
			handle,
			rows: tiles(messageA),
			messages: [messageA],
			keepMounted: true
		});

		fireEvent.click(screen.getByTestId('t-a0'));
		act(() => handle.close());
		for (let i = 0; i < 5; i += 1) act(() => flushRaf());
		// MessageTiles passes a new `{ messageId }` object every render.
		fireEvent.click(screen.getByTestId('t-a2'));

		expect(screen.getByTestId('item-a2')).toHaveAttribute('data-active');
	});

	it('handle.open(itemId) morphs from and marks the mounted trigger for that item', () => {
		const handle = createHandle<Payload>();
		render(KeyedFeed, { handle, rows: tiles(messageA, messageB), messages: [messageA, messageB] });

		act(() => handle.open('b2', { payload: { messageId: 'B' } }));

		expect(screen.getByTestId('item-b2')).toHaveAttribute('data-active');
		expect(hiddenTriggers()).toEqual(['t-b2']);
		expect(screen.getByTestId('t-b2')).toHaveAttribute('aria-expanded', 'true');
		expect(screen.getByTestId('t-a2')).toHaveAttribute('aria-expanded', 'false');
	});

	it('goTo(itemId) navigates by item and onValueChange reports the itemId', () => {
		const handle = createHandle<Payload>();
		const onValueChange = vi.fn();
		render(KeyedFeed, { handle, rows: tiles(messageB), messages: [messageB], onValueChange });

		fireEvent.click(screen.getByTestId('t-b0'));
		act(() => handle.goTo('b2'));

		expect(screen.getByTestId('item-b2')).toHaveAttribute('data-active');
		expect(onValueChange).toHaveBeenLastCalledWith('b2', expect.objectContaining({ index: 2 }));
	});

	it('keyed triggers work inside a Root without a handle', () => {
		render(KeyedFeed, {
			inside: true,
			rows: tiles(messageA, messageB),
			messages: [messageA, messageB]
		});

		fireEvent.click(screen.getByTestId('t-b1'));

		expect(screen.getByTestId('item-b1')).toHaveAttribute('data-active');
		expect(screen.queryByTestId('item-a1')).toBeNull();
		expect(hiddenTriggers()).toEqual(['t-b1']);
		expect(screen.getByTestId('t-b1')).toHaveAttribute('aria-expanded', 'true');
	});

	it('reveal returning false closes without waiting', () => {
		const handle = createHandle<Payload>();
		const { rows, setMounted } = virtualRow(messageB);
		render(KeyedFeed, {
			handle,
			rows,
			messages: [messageB],
			scrollTriggerIntoView: { type: 'onClose', reveal: () => false }
		});

		fireEvent.click(screen.getByTestId('t-b1'));
		act(() => setMounted(false));
		act(() => handle.close());

		expect(handle.isOpen).toBe(false);
	});

	it('reveal returning a Promise waits for it before measuring', async () => {
		const handle = createHandle<Payload>();
		const { rows, setMounted } = virtualRow(messageB);
		let resolve: () => void = () => {};
		const reveal = vi.fn(() => new Promise<void>((r) => (resolve = r)));
		render(KeyedFeed, {
			handle,
			rows,
			messages: [messageB],
			scrollTriggerIntoView: { type: 'onClose', reveal }
		});

		fireEvent.click(screen.getByTestId('t-b1'));
		act(() => setMounted(false));
		act(() => handle.close());
		for (let i = 0; i < 5; i += 1) act(() => flushRaf());
		expect(handle.isOpen).toBe(true);

		await act(async () => {
			setMounted(true);
			resolve();
		});
		await settleRevealWait(handle, 5);

		expect(handle.isOpen).toBe(false);
		expect(morphNameOf(screen.getByTestId('t-b1'))).toBe(MORPH);
	});

	it('does not close after the Root unmounts during a reveal wait', () => {
		const handle = createHandle<Payload>();
		const { rows, setMounted } = virtualRow(messageB);
		const viewer = createToggle(true);
		const onOpenChange = vi.fn();
		const reveal = vi.fn(({ signal }: { signal: AbortSignal }) => {
			expect(signal.aborted).toBe(false);
			return new Promise<void>(() => {});
		});
		render(KeyedFeed, {
			handle,
			rows,
			messages: [messageB],
			viewer,
			scrollTriggerIntoView: { type: 'onClose', reveal },
			onOpenChange
		});

		fireEvent.click(screen.getByTestId('t-b1'));
		act(() => setMounted(false));
		act(() => handle.close());
		const { signal } = reveal.mock.calls[0]![0];
		onOpenChange.mockClear();
		// Upstream's `rerender(<VirtualRow />)`: the Viewer's Root unmounts.
		act(() => (viewer.value = false));
		for (let i = 0; i < 70; i += 1) act(() => flushRaf());

		expect(signal.aborted).toBe(true);
		expect(onOpenChange).not.toHaveBeenCalled();
	});

	it('a Root wrapping the feed never re-renders the feed; only the open gallery and the viewer do', async () => {
		const handle = createHandle<Payload>();
		const rowRenders = new Map<string, number>();
		const tileRenders = new Map<string, number>();
		let viewerRenders = 0;
		const bump = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1);
		const messages = Array.from({ length: 20 }, (_, m) => ({
			id: `m${m}`,
			images: [`m${m}-0`, `m${m}-1`, `m${m}-2`]
		}));

		render(WrappedFeed, {
			handle,
			messages,
			onRowRender: (id) => bump(rowRenders, id),
			onTileRender: (src) => bump(tileRenders, src),
			onViewerRender: () => (viewerRenders += 1)
		});
		// Every counter saw the first render.
		expect([rowRenders.size, tileRenders.size, viewerRenders]).toEqual([20, 60, 1]);
		rowRenders.clear();
		tileRenders.clear();
		viewerRenders = 0;

		fireEvent.click(screen.getByTestId('t-m7-1'));
		expect(screen.getByTestId('item-m7-1')).toHaveAttribute('data-active');
		const viewerRendersOnOpen = viewerRenders;
		act(() => handle.goTo('m7-2'));
		act(() => handle.goTo('m7-0'));
		act(() => handle.close());
		await act(async () => {
			await Promise.resolve();
		});
		act(() => flushRaf());
		expect(handle.isOpen).toBe(false);

		expect(rowRenders.size).toBe(0);
		expect([...tileRenders.keys()].sort()).toEqual(['m7-0', 'm7-1', 'm7-2']);
		// The viewer re-renders for the new payload, not for navigation or close.
		expect(viewerRendersOnOpen).toBeGreaterThan(0);
		expect(viewerRenders).toBe(viewerRendersOnOpen);
	});

	it('returns focus to the keyed trigger on close', async () => {
		const handle = createHandle<Payload>();
		render(KeyedFeed, {
			handle,
			rows: tiles(messageA, messageB),
			messages: [messageA, messageB],
			viewTransition: false
		});

		const trigger = screen.getByTestId('t-b1');
		trigger.focus();
		fireEvent.click(trigger);
		act(() => handle.goTo('b2'));
		act(() => handle.close());
		await act(async () => {
			await Promise.resolve();
		});
		act(() => flushRaf());

		expect(document.activeElement).toBe(screen.getByTestId('t-b2'));
	});

	it('closes a hidden +N item with a crossfade onto its overflow tile without crossfade props', () => {
		const handle = createHandle<Payload>();
		const x: Message = { id: 'x', images: ['x0', 'x1', 'x2', 'x3', 'x4', 'x5'] };
		render(KeyedFeed, {
			handle,
			rows: [{ kind: 'overflow', message: x, messageId: 'x' }],
			messages: [x]
		});

		fireEvent.click(screen.getByTestId('t-x3'));
		act(() => handle.goTo('x5'));
		act(() => handle.close());

		expect(morphNameOf(screen.getByTestId('t-x3'))).toBe(MORPH);
		expect(document.documentElement.getAttribute('data-ramka-crossfade')).not.toBeNull();
	});
});

/** A virtualized row: `row.set(false)` unmounts the message's tiles. */
function createVirtualRow(message: Message) {
	const { rows, setMounted } = virtualRow(message);
	return { rows, row: { set: (next: boolean) => act(() => setMounted(next)) } };
}

function morphNamedElements() {
	return [...document.querySelectorAll<HTMLElement>('*')].filter((el) => morphNameOf(el) === MORPH);
}

describe('keyed triggers: virtualization and close races', () => {
	it('a new open during a reveal wait aborts it and stays open on the new item', () => {
		const handle = createHandle<Payload>();
		const { rows, row } = createVirtualRow(messageB);
		const reveal = vi.fn((_details: { signal: AbortSignal }) => new Promise<void>(() => {}));
		render(KeyedFeed, {
			handle,
			rows,
			messages: [messageB],
			scrollTriggerIntoView: { type: 'onClose', reveal }
		});

		fireEvent.click(screen.getByTestId('t-b1'));
		row.set(false);
		act(() => handle.close());
		const { signal } = reveal.mock.calls[0]![0];
		act(() => handle.open('b2', { payload: { messageId: 'B' } }));
		for (let i = 0; i < 12; i += 1) act(() => flushRaf());

		expect(signal.aborted).toBe(true);
		expect(handle.isOpen).toBe(true);
		expect(screen.getByTestId('item-b2')).toHaveAttribute('data-active');
	});

	it('a second close during a reveal wait joins the first', async () => {
		const handle = createHandle<Payload>();
		const { rows, row } = createVirtualRow(messageB);
		let resolve: () => void = () => {};
		const reveal = vi.fn(() => new Promise<void>((r) => (resolve = r)));
		const onOpenChange = vi.fn();
		render(KeyedFeed, {
			handle,
			rows,
			messages: [messageB],
			scrollTriggerIntoView: { type: 'onClose', reveal },
			onOpenChange
		});

		fireEvent.click(screen.getByTestId('t-b1'));
		row.set(false);
		onOpenChange.mockClear();
		act(() => handle.close());
		act(() => handle.close());
		await act(async () => {
			row.set(true);
			resolve();
		});
		await settleRevealWait(handle, 5);

		expect(reveal).toHaveBeenCalledOnce();
		expect(handle.isOpen).toBe(false);
		expect(onOpenChange.mock.calls).toEqual([[false]]);
	});

	it('a remounted origin trigger takes over aria-expanded and the close morph', () => {
		const handle = createHandle<Payload>();
		const { rows, row } = createVirtualRow(messageB);
		render(KeyedFeed, { handle, rows, messages: [messageB] });

		const original = screen.getByTestId('t-b1');
		fireEvent.click(original);
		row.set(false);
		row.set(true);
		const remounted = screen.getByTestId('t-b1');
		expect(remounted).not.toBe(original);
		expect(remounted).toHaveAttribute('aria-expanded', 'true');

		act(() => handle.close());
		expect(morphNameOf(remounted)).toBe(MORPH);
	});

	it('without view transitions, a close skips the reveal wait', () => {
		const handle = createHandle<Payload>();
		const { rows, row } = createVirtualRow(messageB);
		const reveal = vi.fn();
		render(KeyedFeed, {
			handle,
			rows,
			messages: [messageB],
			scrollTriggerIntoView: { type: 'onClose', reveal },
			viewTransition: false
		});

		fireEvent.click(screen.getByTestId('t-b1'));
		row.set(false);
		act(() => handle.close());

		expect(handle.isOpen).toBe(false);
	});

	it('with no mounted trigger and no reveal, the close fades instead of morphing', () => {
		const handle = createHandle<Payload>();
		const { rows, row } = createVirtualRow(messageB);
		render(KeyedFeed, { handle, rows, messages: [messageB] });

		fireEvent.click(screen.getByTestId('t-b1'));
		row.set(false);
		act(() => handle.close());

		expect(handle.isOpen).toBe(false);
		expect(morphNamedElements()).toEqual([]);
	});

	it("asks to reveal on navigation ('onChange') and aborts that reveal on the next navigation", () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		try {
			const handle = createHandle<Payload>();
			const { rows, row } = createVirtualRow(messageB);
			const reveal = vi.fn(
				(_details: { reason: string; itemId: string; signal: AbortSignal }) => {}
			);
			render(KeyedFeed, {
				handle,
				rows,
				messages: [messageB],
				scrollTriggerIntoView: [{ type: 'onChange', behavior: 'instant', reveal }]
			});

			fireEvent.click(screen.getByTestId('t-b0'));
			row.set(false);
			act(() => handle.goTo('b2'));
			act(() => vi.advanceTimersByTime(200));

			expect(reveal).toHaveBeenCalledOnce();
			const details = reveal.mock.calls[0]![0];
			expect(details).toMatchObject({ reason: 'onChange', itemId: 'b2' });
			expect(details.signal.aborted).toBe(false);

			act(() => handle.goTo('b1'));
			expect(details.signal.aborted).toBe(true);
		} finally {
			vi.useRealTimers();
		}
	});

	it("asks to reveal once the open completes ('onOpenComplete') when the trigger isn't mounted", async () => {
		const handle = createHandle<Payload>();
		const { rows, row } = createVirtualRow(messageB);
		const reveal = vi.fn((_details: { reason: string; itemId: string }) => {});
		render(KeyedFeed, {
			handle,
			rows,
			messages: [messageB],
			viewTransition: false,
			scrollTriggerIntoView: [{ type: 'onOpenComplete', behavior: 'instant', reveal }]
		});

		row.set(false);
		act(() => handle.open('b2', { payload: { messageId: 'B' } }));
		// Open completes after a frame plus the (empty) animations' settle microtask.
		await act(async () => {
			flushRaf();
			await Promise.resolve();
		});

		expect(reveal).toHaveBeenCalledOnce();
		expect(reveal.mock.calls[0]![0]).toMatchObject({ reason: 'onOpenComplete', itemId: 'b2' });
	});

	it("a close doesn't call another moment's reveal when there's no onClose option", () => {
		const handle = createHandle<Payload>();
		const { rows, row } = createVirtualRow(messageB);
		const reveal = vi.fn((_details: { reason: string; itemId: string }) => {});
		render(KeyedFeed, {
			handle,
			rows,
			messages: [messageB],
			scrollTriggerIntoView: [{ type: 'onChange', behavior: 'instant', reveal }]
		});

		fireEvent.click(screen.getByTestId('t-b1'));
		row.set(false);
		act(() => handle.close());

		expect(reveal).not.toHaveBeenCalled();
	});
});

describe('keyed triggers: galleries and stand-ins', () => {
	it('opening another gallery while open swaps the viewer to it', () => {
		const handle = createHandle<Payload>();
		render(KeyedFeed, { handle, rows: tiles(messageA, messageB), messages: [messageA, messageB] });

		fireEvent.click(screen.getByTestId('t-a0'));
		act(() => handle.open('b2', { payload: { messageId: 'B' } }));

		expect(screen.getByTestId('item-b2')).toHaveAttribute('data-active');
		expect(screen.queryByTestId('item-a0')).toBeNull();
		expect(screen.getByTestId('t-b2')).toHaveAttribute('aria-expanded', 'true');
		expect(screen.getByTestId('t-a0')).toHaveAttribute('aria-expanded', 'false');
	});

	it("reports the opened item when it sits at the active index of another gallery's item", () => {
		const handle = createHandle<Payload>();
		const onValueChange = vi.fn();
		render(KeyedFeed, {
			handle,
			rows: tiles(messageA, messageB),
			messages: [messageA, messageB],
			onValueChange
		});

		fireEvent.click(screen.getByTestId('t-a0'));
		expect(onValueChange).toHaveBeenLastCalledWith('a0', expect.objectContaining({ index: 0 }));
		act(() => handle.close());
		fireEvent.click(screen.getByTestId('t-b0'));
		expect(onValueChange).toHaveBeenLastCalledWith('b0', expect.objectContaining({ index: 0 }));
		expect(screen.getByTestId('item-b0')).toHaveAttribute('data-active');
	});

	it('the same item rendered twice (a reply quote): the clicked copy is the origin', () => {
		const handle = createHandle<Payload>();
		render(KeyedFeed, { handle, rows: tiles(messageB, messageB), messages: [messageB] });

		const [first, second] = screen.getAllByTestId('t-b1') as [HTMLElement, HTMLElement];
		fireEvent.click(first);

		expect(first).toHaveAttribute('aria-expanded', 'true');
		expect(second).toHaveAttribute('aria-expanded', 'false');
		expect(first).toHaveAttribute('data-morph-target');
		expect(second).not.toHaveAttribute('data-morph-target');
		act(() => handle.close());
		expect(morphNameOf(first)).toBe(MORPH);
		expect(morphNameOf(second)).toBe('');
	});

	it("an item's own trigger beats an overflow stand-in, and closes without a crossfade", () => {
		const handle = createHandle<Payload>();
		const x: Message = { id: 'x', images: ['x0', 'x1', 'x2', 'x3', 'x4', 'x5'] };
		render(KeyedFeed, {
			handle,
			rows: [
				{ kind: 'overflow', message: x, messageId: 'x' },
				// x5 also appears on its own, e.g. quoted in a reply.
				{ kind: 'single', itemId: 'x5', messageId: 'x' }
			],
			messages: [x]
		});

		fireEvent.click(screen.getByTestId('t-x3'));
		act(() => handle.goTo('x5'));
		expect(hiddenTriggers()).toEqual(['t-x5']);
		act(() => handle.close());

		expect(morphNameOf(screen.getByTestId('t-x5'))).toBe(MORPH);
		expect(morphNameOf(screen.getByTestId('t-x3'))).toBe('');
		expect(document.documentElement.getAttribute('data-ramka-crossfade')).toBeNull();
	});
});

describe('keyed triggers: deep links, payload and controlled state', () => {
	it('defaultOpen + defaultPayload + defaultValue renders the linked gallery on first render', () => {
		const handle = createHandle<Payload>();
		const onPayload = vi.fn();
		render(KeyedFeed, {
			handle,
			rows: tiles(messageA, messageB),
			messages: [messageA, messageB],
			onPayload,
			defaultOpen: true,
			defaultPayload: { messageId: 'B' },
			value: 'b2',
			viewTransition: false
		});

		expect(onPayload).toHaveBeenNthCalledWith(1, { messageId: 'B' });
		expect(screen.getByTestId('item-b2')).toHaveAttribute('data-active');
	});

	it('the hook sees defaultPayload, then the next opening trigger replaces it', async () => {
		const seen: (Payload | undefined)[] = [];
		const handle = createHandle<Payload>();
		render(KeyedFeed, {
			handle,
			inside: true,
			rows: [{ message: messageA, bare: true }],
			messages: [messageA, messageB],
			onPayload: (payload) => seen.push(payload),
			defaultOpen: true,
			defaultPayload: { messageId: 'B' },
			viewTransition: false
		});
		expect(seen[0]).toEqual({ messageId: 'B' });

		act(() => handle.close());
		await act(async () => {
			await Promise.resolve();
		});
		act(() => flushRaf());
		// Kept through the close, until the next open.
		expect(seen[seen.length - 1]).toEqual({ messageId: 'B' });

		fireEvent.click(screen.getByTestId('t-a1'));
		expect(seen[seen.length - 1]).toEqual({ messageId: 'A' });
		expect(screen.getByTestId('item-a1')).toHaveAttribute('data-active');
	});

	it('controlled open: a keyed open reports the itemId, and the parent can close it', () => {
		const handle = createHandle<Payload>();
		const onValueChange = vi.fn();
		const open = createToggle(false);
		const setOpen = (next: boolean) => (open.value = next);
		render(KeyedFeed, {
			handle,
			rows: tiles(messageB),
			messages: [messageB],
			open,
			onValueChange,
			viewTransition: false
		});

		fireEvent.click(screen.getByTestId('t-b2'));
		expect(handle.isOpen).toBe(true);
		expect(screen.getByTestId('item-b2')).toHaveAttribute('data-active');
		expect(onValueChange).toHaveBeenLastCalledWith('b2', expect.objectContaining({ index: 2 }));

		act(() => setOpen(false));
		expect(handle.isOpen).toBe(false);
	});
});

describe('keyed triggers: dev warnings and notification cost', () => {
	it('useLightboxPayload throws outside a Root', () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(() => render(Orphan)).toThrow('getLightboxPayload must be used within a Lightbox.Root');
	});

	it('errors on a Trigger without an itemId, even one given a legacy index', () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => {});
		const needsItemId = expect.stringContaining('[ramka] Lightbox.Trigger needs an `itemId`');

		render(LooseTrigger, { triggerProps: {} });
		expect(error).toHaveBeenCalledWith(needsItemId);

		cleanup();
		error.mockClear();
		render(LooseTrigger, { triggerProps: { index: 0 } });
		expect(error).toHaveBeenCalledWith(needsItemId);
	});

	it('does not error on a Trigger with an itemId', () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => {});
		render(LooseTrigger, { triggerProps: { itemId: 'a' } });

		expect(error).not.toHaveBeenCalledWith(expect.stringContaining('needs an `itemId`'));
	});

	it('goTo to a missing itemId warns and stays put', () => {
		const handle = createHandle<Payload>();
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		render(KeyedFeed, { handle, rows: tiles(messageB), messages: [messageB] });

		fireEvent.click(screen.getByTestId('t-b0'));
		act(() => handle.goTo('nope'));
		expect(warn).toHaveBeenCalledWith(
			expect.stringContaining('no mounted Lightbox.Item has itemId "nope"')
		);
		expect(screen.getByTestId('item-b0')).toHaveAttribute('data-active');
	});

	it('warns when two Items in the open gallery share an itemId', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		render(DuplicateItems);

		expect(warn).toHaveBeenCalledWith(
			expect.stringContaining('Two Lightbox.Items share itemId "same"')
		);
	});

	it('a keyed trigger on an unbound handle warns and opens nothing', () => {
		const handle = createHandle<Payload>();
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		render(MessageTiles, { message: messageA, handle });

		fireEvent.click(screen.getByTestId('t-a0'));

		expect(warn).toHaveBeenCalledWith(expect.stringContaining('before a Lightbox.Root'));
		expect(handle.isOpen).toBe(false);
	});

	// Not in ramka's suite. Each Item's registration used to notify every
	// Trigger and Item, so opening n items cost n²: 1,500 took 13 s on a
	// throttled phone (issue #4). Quadratic growth makes 4× the items ~16×
	// slower; linear, ~4×.
	it('opening a gallery takes time linear in its size', () => {
		const openMs = (count: number) => {
			render(Gallery, { root: { viewTransition: false }, triggers: count, items: count });
			const start = performance.now();
			act(() => fireEvent.click(screen.getByTestId(`trigger-${count >> 1}`)));
			const elapsed = performance.now() - start;
			expect(document.querySelectorAll('[data-ramka-slide]')).toHaveLength(count);
			cleanup();
			return elapsed;
		};
		openMs(50);
		const small = Math.min(openMs(200), openMs(200));
		const large = Math.min(openMs(800), openMs(800));
		expect(large / small).toBeLessThan(8);
	});

	// Not in ramka's suite. Every Trigger, Item and Thumbnail read the active
	// index, so each step reran all of them: an arrow step cost time linear in
	// the gallery size. Now only the parts whose state changed rerun.
	it('a step takes the same time in a large gallery as in a small one', () => {
		const stepMs = (count: number, loop = false) => {
			render(Gallery, {
				root: { viewTransition: false, open: true, value: String(count >> 1), loop },
				triggers: count,
				items: count
			});
			const content = document.querySelector('[data-ramka-content]')!;
			const press = (key: string) =>
				act(() => {
					fireEvent.keyDown(content, { key });
					flushRaf();
				});
			press('ArrowRight');
			const start = performance.now();
			for (let i = 0; i < 10; i += 1) press('ArrowRight');
			const elapsed = performance.now() - start;
			const mounted = () =>
				Array.from(document.querySelectorAll('[data-ramka-item]'), (item) =>
					Number(item.getAttribute('data-index'))
				).sort((a, b) => a - b);
			const active = (count >> 1) + 11;
			expect(mounted()).toEqual([active - 1, active, active + 1]);
			expect(screen.getByTestId(`trigger-${active}`)).toHaveAttribute('data-active');
			expect(screen.getByTestId(`trigger-${active - 1}`)).not.toHaveAttribute('data-active');
			if (loop) {
				press('Home');
				press('ArrowLeft');
				expect(mounted()).toEqual([0, count - 2, count - 1]);
			}
			cleanup();
			return elapsed;
		};
		stepMs(50, true);
		const small = Math.min(stepMs(200), stepMs(200));
		const large = Math.min(stepMs(800), stepMs(800));
		expect(large / small).toBeLessThan(2);
	});

	it('mounting triggers notifies no one that does not look them up, closed or open', async () => {
		const handle = createHandle<Payload>();
		const many = Array.from({ length: 50 }, (_, m) => ({
			id: `n${m}`,
			images: [`n${m}-0`, `n${m}-1`]
		}));
		const show = createToggle(false);
		const showMany = (next: boolean) => (show.value = next);
		render(KeyedFeed, {
			handle,
			rows: [{ message: messageA }, ...many.map((message) => ({ message, row: show }))],
			messages: [messageA, ...many]
		});
		const notify = vi.fn();
		const unsubscribe = subscribeLightboxHandle(handle, notify);

		await act(async () => {
			showMany(true);
			await Promise.resolve();
		});
		await act(async () => {
			showMany(false);
			await Promise.resolve();
		});
		expect(notify).not.toHaveBeenCalled();

		fireEvent.click(screen.getByTestId('t-a0'));
		await act(async () => {
			await Promise.resolve();
		});
		notify.mockClear();
		await act(async () => {
			showMany(true);
			await Promise.resolve();
		});
		expect(notify).not.toHaveBeenCalled();
		unsubscribe();
	});
});
