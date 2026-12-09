/**
 * Root state for one lightbox, shared with every part through context.
 *
 * Svelte's fine-grained reactivity does the work the React original needed a
 * hot-state store for: a Trigger reading `state.activeIndex === index` only
 * re-runs that expression on navigation. So this is one class with:
 *
 * - reactive fields (`$state` / `$derived`) for what parts render from;
 * - plain fields and Maps for what the engines read at event time (DOM
 *   registries, scroll geometry) — nothing renders from those;
 * - the open/close orchestration (scroll lock, focus return, morph hand-off),
 *   with the same ordering as the original Root.
 *
 * Layer map:
 *   Root (state + registries)
 *     ├─ Trigger
 *     └─ Portal
 *          ├─ Backdrop
 *          └─ Content          dialog: focus, Escape, accessible name
 *               ├─ Slides → Slide → Item → Media
 *               └─ chrome      Close, Prev/Next, Counter, Caption, thumbs
 */
import { createContext, flushSync, tick, untrack, type Snippet } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { DEV } from 'esm-env';
import { KeyedNotifier } from './keyed-notifier.svelte';

import {
	getMorphRuntimeSync,
	loadMorphRuntime,
	prefetchMorphRuntime
} from './lightbox-morph-loader';
import { findDestinationMorphTarget } from './morph-target';
import { prefetchZoomRuntime } from './lightbox-zoom-loader';
import { isAndroidBlinkSnapshotRoot } from './is-android-blink';
import { shouldYieldBeforeCapture } from './vt-capture-yield';
import { scheduleWarmUp } from './schedule-warm-up';
import { DEFAULT_DECODE_MAX_WAIT, isLowEndDevice, supportsViewTransitions } from './vt-constants';
import {
	resolveScrollTriggerOption,
	resolveTriggerIndex,
	scrollTriggerEl,
	type ScrollTriggerIntoView,
	type ScrollTriggerMoment,
	type ScrollTriggerReveal
} from './scroll-trigger';
import {
	bindLightboxHandle,
	type AnyLightboxHandle,
	type LightboxHandleHost,
	type LightboxHandleOpenOptions,
	type LightboxHandleTriggerRegistration
} from './lightbox-handle.svelte';
import type { SlidesGeometry } from './lightbox-slides-geometry';
import type { TextDirection } from './lightbox-direction';
import type { LightboxViewTransitionPreset } from './vt-timing';
import type { MorphHost, ViewTransitionMorph } from './view-transition-morph';

export type NavigationSource =
	'trigger' | 'keyboard' | 'thumbnail' | 'button' | 'scroll' | 'imperative';

/** The connected Trigger an item of the open gallery morphs to and from. */
export interface LightboxTriggerMatch {
	element: HTMLElement;
	/** The trigger's own `image`; `null` for a stand-in, which shows another photo. */
	image: HTMLImageElement | null;
	/** A "+N" tile covering the item through `overflowItemIds`. */
	standIn: boolean;
}

/** Options for a close (`setOpen(false, …)`) that tune return-focus behavior. */
export interface LightboxCloseOptions {
	/**
	 * `true` — keyboard close (Escape): show the trigger's focus ring.
	 * `false` — pointer/touch close: no ring. Omitted — browser heuristic.
	 */
	focusVisible?: boolean;
}

/** Context passed to `onBeforeOpen`. */
export interface LightboxBeforeOpenContext {
	/** Capture destination (item `morph` target / Media / item), if any. */
	destination: Element | null;
	/** Aborts when a newer open/close wins. */
	signal: AbortSignal;
}
export type LightboxBeforeOpen = (ctx: LightboxBeforeOpenContext) => void | Promise<void>;

/** Context passed to `onBeforeClose`. */
export interface LightboxBeforeCloseContext {
	destination: Element | null;
}
export type LightboxBeforeClose = (ctx: LightboxBeforeCloseContext) => void;

/** A caption registered by `Lightbox.Item`: plain text or a snippet. */
export type LightboxCaptionContent = string | Snippet;

/**
 * The active slide's zoom, published by its `Lightbox.Zoom` so controls that
 * live above every slide (ZoomIn / ZoomOut in the chrome, Content's keys,
 * Slides' swipe lock, the close morph) can drive it. Reads are live.
 */
export interface ActiveZoomControls {
	readonly canZoomIn: boolean;
	readonly canZoomOut: boolean;
	zoomIn(): void;
	zoomOut(): void;
	/**
	 * Reset to the minimum zoom. `true` replaces the pose synchronously (no
	 * animation) — the Firefox zoomed-close workaround before capture.
	 */
	reset(rapid?: boolean): void;
	/** Glide the pan by content-space px (instant under reduced motion). */
	panBy(dx: number, dy: number): void;
	/** The slide's keyboard pan step, in content px. */
	readonly keyboardPanDistance: number;
	/** Live zoom level, including mid-animation (1 = not zoomed). */
	getZoom(): number;
}

/**
 * The Root's props, as an object of getters (and setters for the bindable
 * `open` / `value`), so every read is current.
 */
export interface LightboxStateProps {
	open: boolean;
	/** `itemId` of the active item; `undefined` until one is named or navigated to. */
	value: string | undefined;
	readonly onOpenChange?: (open: boolean) => void;
	readonly onOpenChangeComplete?: (open: boolean) => void;
	readonly onValueChange?: (
		value: string,
		details: { index: number; source: NavigationSource }
	) => void;
	readonly onBeforeOpen?: LightboxBeforeOpen;
	readonly onBeforeClose?: LightboxBeforeClose;
	readonly itemIds?: readonly string[];
	readonly defaultPayload?: unknown;
	readonly loop: boolean;
	readonly dir?: TextDirection;
	readonly viewTransition: boolean | LightboxViewTransitionPreset;
	readonly morphTo: 'active' | 'origin' | 'closest';
	readonly scrollTriggerIntoView: ScrollTriggerIntoView;
	readonly awaitImageDecode: boolean | number;
}

/**
 * Most recently mounted connected registration, preferring `preferred` (the
 * trigger that opened the lightbox) — a message can render the same image
 * twice, e.g. a reply quote.
 */
function pickTriggerRegistration(
	regs: LightboxHandleTriggerRegistration[] | undefined,
	preferred: HTMLElement | null
): LightboxHandleTriggerRegistration | null {
	let pick: LightboxHandleTriggerRegistration | null = null;
	if (!regs) return pick;
	for (let i = regs.length - 1; i >= 0; i -= 1) {
		const reg = regs[i]!;
		if (!reg.element?.isConnected) continue;
		if (reg.element === preferred) return reg;
		pick ??= reg;
	}
	return pick;
}

/**
 * Waits for the running animations on `el` to finish, then calls `onSettled`
 * if `isCurrent()` still holds, so a superseding open/close aborts it.
 */
function runAfterAnimations(
	el: HTMLElement | null,
	isCurrent: () => boolean,
	onSettled: () => void
): void {
	if (!el) {
		onSettled();
		return;
	}
	Promise.allSettled(el.getAnimations().map((a) => a.finished)).then(() => {
		if (isCurrent()) onSettled();
	});
}

export class LightboxState {
	readonly #props: LightboxStateProps;

	/**
	 * Stable id prefix (tab ↔ tabpanel ids, dialog id). Built from Root's
	 * `$props.id()`, so server HTML and hydration agree.
	 */
	readonly baseId: string;

	// ── Reactive state ──────────────────────────────────────────────────────
	/** Whether the portal is in the DOM (stays true during exit animations). */
	mounted = $state(false);
	/**
	 * Mounted but must not paint: VT open pre-mount, and the Android Chrome VT
	 * close hold. Content/Backdrop render `visibility: hidden` meanwhile.
	 */
	preparing = $state(false);
	/** Items created so far, outside reactivity (see registerItem). */
	#countedItems = 0;
	#registeredItems = $state(0);
	#virtualSlides = $state(0);
	#tablists = $state(0);
	/** Caption registry, keyed by item index. */
	readonly captions = new SvelteMap<number, LightboxCaptionContent>();

	open = $derived.by(() => this.#props.open);
	loop = $derived.by(() => this.#props.loop);
	/** Resolved reading direction (behavior); `'ltr'` when omitted. */
	dir = $derived.by<TextDirection>(() => this.#props.dir ?? 'ltr');
	/** The `dir` prop as given — written to the portal host only when set. */
	dirAttribute = $derived.by(() => this.#props.dir);
	viewTransition = $derived.by(() => this.#props.viewTransition !== false);
	transitionPreset = $derived.by(() => this.#props.viewTransition);
	morphTo = $derived.by(() => this.#props.morphTo);
	/** Root's `itemIds`: the full gallery `Lightbox.VirtualSlides` windows over. */
	itemIds = $derived.by(() => this.#props.itemIds);
	/**
	 * Registered item count. `itemIds` answers instead until items register (a
	 * server render), and always under `Lightbox.VirtualSlides`, which only
	 * mounts a window of them.
	 */
	itemCount = $derived.by(() => {
		const listed = this.#props.itemIds;
		if (this.#virtualSlides > 0 && listed) return listed.length;
		return this.#registeredItems > 0 ? this.#registeredItems : (listed?.length ?? 0);
	});
	hasTablist = $derived(this.#tablists > 0);

	// ── The active item, by `itemId` ────────────────────────────────────────
	// Parts work by position, so the id resolves to an index here: through the
	// registered items, or `itemIds` for the ones that aren't mounted (a server
	// render, the slides VirtualSlides hasn't mounted). The registry always wins.
	readonly #itemIndexById = new Map<string, number>();
	readonly #itemIdByIndex = new Map<number, string>();
	/**
	 * The registries are plain Maps read at event time; whatever derives from
	 * them reads this first. Bumped only when a registration changes an answer
	 * a reaction looked up since the last bump (the `#watched*` keys): a bump
	 * re-checks every Trigger and Item, so bumping per registration made
	 * mounting n items cost n².
	 */
	#keyedVersion = $state(0);
	readonly #watchedItemIds = new Set<string>();
	readonly #watchedIndexes = new Set<number>();
	readonly #watchedTriggerIds = new Set<string>();
	#listedIndexById = $derived.by(() => {
		const ids = this.#props.itemIds;
		return ids ? new Map(ids.map((id, index) => [id, index])) : null;
	});
	/**
	 * The last resolved position. `itemId` is kept once known, so the active
	 * item is followed by identity when items are inserted before it. An id
	 * that hasn't resolved yet (its item mounts later) keeps the index until
	 * `registerItemId` catches up.
	 */
	#position = $state.raw<{ index: number; itemId: string | undefined }>({
		index: 0,
		itemId: undefined
	});

	activeIndex = $derived.by(() => {
		const value = this.#props.value;
		if (value !== undefined) {
			const index = this.indexOfItemId(value);
			if (index !== undefined) return index;
		}
		return this.#position.index;
	});
	/**
	 * `itemId` of the active item, known without any Item mounted from `value`
	 * or the last navigation. What server-rendered Triggers compare against,
	 * since items register only in effects.
	 */
	activeItemId = $derived.by(() => {
		const value = this.#props.value;
		if (value !== undefined) return value;
		const kept = this.#position.itemId;
		if (kept !== undefined && this.indexOfItemId(kept) !== undefined) return kept;
		return this.itemIdAt(this.#position.index) ?? kept;
	});
	/**
	 * An open by `itemId` is waiting for its Item to register: `activeIndex` is
	 * still the previous one. Items render as inactive and outside the preload
	 * window until it resolves, so the stale index mounts no slide content.
	 */
	resolvingOpen = $state(false);
	/**
	 * Payload of the current open (Trigger `payload` / `handle.open(id, { payload })`).
	 * Set in the opening event, so it commits in the same synchronous flush as
	 * the hidden pre-mount and the items it describes exist before capture.
	 */
	payload = $state.raw<unknown>(undefined);

	#prevIndex: number;
	#direction: 'forward' | 'backward' = 'forward';
	/**
	 * Last navigation direction (navigation order, not reading direction),
	 * derived alongside `activeIndex` so controlled `value` updates get it too.
	 */
	direction = $derived.by(() => {
		const index = this.activeIndex;
		if (index !== this.#prevIndex) {
			this.#direction = index > this.#prevIndex ? 'forward' : 'backward';
			this.#prevIndex = index;
		}
		return this.#direction;
	});

	/** Index of the item the viewer was opened at (`morphTo="origin"`). */
	openingTriggerIndex = $state(0);
	/**
	 * The exact trigger element that opened the lightbox (the clicked one, or
	 * the item's mounted trigger for `handle.open(itemId)`). `null` on opens
	 * with no originating element.
	 */
	openingTriggerElement = $state.raw<HTMLElement | null>(null);
	/**
	 * True from the start of an open until it settles. `Lightbox.Item` holds
	 * its morph placeholder until then (clearing it mid-morph flashes on iOS).
	 */
	openTransitionPending = $state(false);
	/** The active slide's zoom (see `ActiveZoomControls`), when it has one. */
	activeZoom = $state.raw<ActiveZoomControls | null>(null);
	/** The `Lightbox.Content` element. Reactive: the zoom engine binds to it. */
	dialogElement = $state.raw<HTMLElement | null>(null);
	/** The `Lightbox.Stage` element, when one is mounted (zoom binds to it too). */
	stageElement = $state.raw<HTMLElement | null>(null);

	// ── Engine registries (read at event time; nothing renders from them) ──
	/** Set by Slides while a user scroll/fling is in flight. */
	navigationLocked = false;
	// ── The trigger ↔ item join (Trigger / Item `itemId`) ───────────────────
	// One Root can serve many galleries whose triggers all register at once
	// (every image in a chat feed). Triggers register by `itemId`; `triggerAt`
	// joins them to an item's index on read, so the morph engine, `closest`,
	// placeholders, scroll-into-view and focus return only ever see the open
	// gallery, and always a connected element.
	readonly #keyedTriggers = new Map<string, LightboxHandleTriggerRegistration[]>();
	/**
	 * Triggers standing in for items they don't show (`overflowItemIds`): the
	 * fallback when an item has no trigger of its own. They take the morph but
	 * never lend their image as the item's placeholder — it's another photo.
	 */
	readonly #overflowTriggers = new Map<string, LightboxHandleTriggerRegistration[]>();
	/** Trigger → its designated morph descendant. */
	readonly triggerMorphElements = new WeakMap<HTMLElement, HTMLElement>();
	openingTriggerImage: HTMLImageElement | null = null;
	activeItemElement: HTMLElement | null = null;
	/** Item → its designated morph descendant (`morph` → Media → image). */
	readonly itemMorphElements = new WeakMap<HTMLElement, HTMLElement>();
	/** Shared capture destination (Stage `morph`). */
	destinationMorphElement: HTMLElement | null = null;
	backdropElement: HTMLElement | null = null;
	slidesViewport: HTMLElement | null = null;
	slidesGeometry: SlidesGeometry = { offsets: [], base: 0, step: 1, count: 0 };
	readonly #slidesViewportListeners = new Set<() => void>();
	/**
	 * A mounted `Lightbox.ThumbnailStrip`'s discrete-nav entry point. `navigate`
	 * routes keyboard / Previous / Next through it so the strip scrubs with the
	 * stage.
	 */
	thumbnailStripSelect: ((index: number, source: NavigationSource) => void) | null = null;

	/** Bumped by every open/close; async steps of a superseded one bail. */
	#closeGen = 0;
	#closeFocusVisible: boolean | undefined;
	/**
	 * `itemId` the close landed on, for re-resolving return focus when its
	 * trigger unmounted (or remounted as a new element) during the close.
	 */
	#closeFocusItemId: string | null = null;
	#beforeOpenAbort: AbortController | null = null;
	#scrollLockCleanup: (() => void) | null = null;
	#selectionGuardCleanup: (() => void) | null = null;
	/** Last open value setOpen took responsibility for (external-sync guard). */
	#lastInternalOpen: boolean;
	#morph: ViewTransitionMorph | null = null;
	/** `itemId` an open is waiting on: resolved to an index when that item mounts. */
	#pendingOpenItemId: string | null = null;
	#pendingOpenSource: NavigationSource = 'trigger';
	/**
	 * `itemId` of the trigger that opened the lightbox, so a remount of that
	 * row (virtualizer churn) re-adopts the new element as the origin.
	 */
	#openingItemId: string | null = null;
	/** A `reveal` asked for while open: the next navigation, the close, or unmount supersedes it. */
	#openRevealAbort: AbortController | null = null;
	/** A close waiting on `reveal`: superseded by any newer open, and by unmount. */
	#revealWait: AbortController | null = null;

	constructor(props: LightboxStateProps, uid: string) {
		this.#props = props;
		this.baseId = `ramka-${uid}`;
		const value = props.value;
		const index = value === undefined ? undefined : this.indexOfItemId(value);
		this.#position = { index: Math.max(0, index ?? 0), itemId: value };
		this.#prevIndex = this.#position.index;
		this.#lastInternalOpen = props.open;
		this.mounted = props.open;
		this.payload = props.defaultPayload;
	}

	// ── Lifecycle wiring (called once by Root) ──────────────────────────────

	/** Effects that live for the Root's lifetime. Call from Root's script. */
	connect(): void {
		// Initially-open lightbox: acquire the lock; release on unmount. Mount
		// and unmount only (untracked): rerunning on `mounted` would release the
		// lock as a close morph unmounts the portal, letting the page scroll
		// behind the in-flight close. Later opens and closes lock themselves.
		$effect(() => {
			if (untrack(() => this.mounted && !this.preparing)) this.#lockScroll();
			return () => {
				this.#unlockScroll();
				this.#revealWait?.abort();
				this.#revealWait = null;
			};
		});

		// Sync `mounted` to externally-driven `open` changes (a bound value set
		// by something other than Trigger / Close). Plain mount swap, no morph.
		$effect(() => {
			const open = this.open;
			if (open === this.#lastInternalOpen) return;
			this.#lastInternalOpen = open;
			if (open) {
				this.openingTriggerElement = null;
				this.openingTriggerImage = null;
				this.mounted = true;
				this.#lockScroll();
				return;
			}
			const gen = ++this.#closeGen;
			this.#notifyBeforeClose();
			runAfterAnimations(
				this.dialogElement,
				() => this.#closeGen === gen,
				() => {
					this.mounted = false;
					this.#unlockScroll();
				}
			);
		});

		// Per-item readers (see `isActiveIndex`): rerun the ones whose answer
		// changed. Pre effects run before the parts' template effects.
		let notifiedIndex = untrack(() => this.activeIndex);
		$effect.pre(() => {
			const index = this.activeIndex;
			if (index === notifiedIndex) return;
			const previous = notifiedIndex;
			notifiedIndex = index;
			untrack(() => {
				this.#notifyIndexesAround(previous);
				this.#notifyIndexesAround(index);
			});
		});
		let notifiedTarget = untrack(() => this.#closeTriggerElement);
		$effect.pre(() => {
			const target = this.#closeTriggerElement;
			if (target === notifiedTarget) return;
			const previous = notifiedTarget;
			notifiedTarget = target;
			untrack(() => {
				if (previous) this.#morphTargetReaders.notify(previous);
				if (target) this.#morphTargetReaders.notify(target);
			});
		});

		// A `reveal` requested while open is superseded by the next navigation,
		// the close, or unmount.
		$effect(() => {
			void this.open;
			void this.activeIndex;
			return () => {
				this.#openRevealAbort?.abort();
				this.#openRevealAbort = null;
			};
		});

		// Scroll the close-morph trigger into view when the index changes while
		// open (idle-debounced; never on the open edge).
		let prev = { open: this.open, activeIndex: this.activeIndex };
		let timer = 0;
		$effect(() => {
			const open = this.open;
			const activeIndex = this.activeIndex;
			const before = prev;
			prev = { open, activeIndex };
			// Untracked, like ramka's ref: a consumer passing a fresh inline config
			// on every render must not rerun this and cancel the pending scroll.
			const config = untrack(() => this.#props.scrollTriggerIntoView);
			if (!resolveScrollTriggerOption(config, 'onChange')) return;
			if (!open || !before.open || before.activeIndex === activeIndex) return;
			window.clearTimeout(timer);
			timer = window.setTimeout(() => {
				if (!prev.open || prev.activeIndex !== activeIndex) return;
				this.#scrollTriggerForMoment('onChange');
			}, 120);
			return () => window.clearTimeout(timer);
		});

		// Warm the morph engine once the page is idle (never during hydration).
		$effect(() => {
			if (!this.viewTransition || !supportsViewTransitions() || isLowEndDevice()) return;
			return scheduleWarmUp(prefetchMorphRuntime);
		});

		// `value` is only checked against the first items to mount; later
		// galleries (a shared Root's next payload) legitimately don't contain it.
		if (DEV) {
			let checkedValue: string | undefined;
			$effect(() => {
				const requested = this.#props.value;
				if (requested === undefined || this.#registeredItems === 0) return;
				if (checkedValue === requested) return;
				checkedValue = requested;
				if (this.indexOfItemId(requested) !== undefined) return;
				console.warn(
					`[ramka] Lightbox.Root value "${requested}" ` +
						'does not match the itemId of any mounted Lightbox.Item.'
				);
			});
		}
	}

	// ── Registries ───────────────────────────────────────────────────────────

	// Registration runs inside the parts' effects. `untrack` keeps those
	// effects from depending on the state they write (an update loop).

	/**
	 * Counts an Item while it is created; returns its unregistration. The
	 * reactive total is published by {@link publishItemCount} from the Items'
	 * effects, so every Item created in one flush is counted before the first
	 * publish and `itemCount` jumps straight to the new total, the way React's
	 * batched registration does in the original. Publishing per registration
	 * made each Item's loop-wrapped preload distance run against a partial
	 * count: opening a looping gallery mounted every Item for a moment, and
	 * fetched every full-size image with it.
	 */
	registerItem(): () => void {
		this.#countedItems += 1;
		return () => {
			this.#countedItems -= 1;
			this.publishItemCount();
		};
	}

	publishItemCount(): void {
		untrack(() => (this.#registeredItems = this.#countedItems));
	}

	/**
	 * A mounted `Lightbox.VirtualSlides` registers so `itemCount` comes from
	 * `itemIds` instead of the mounted items. Returns the unregistration.
	 */
	registerVirtualSlides(): () => void {
		untrack(() => (this.#virtualSlides += 1));
		return () => untrack(() => (this.#virtualSlides -= 1));
	}

	registerTablist(): () => void {
		untrack(() => (this.#tablists += 1));
		return () => untrack(() => (this.#tablists = Math.max(0, this.#tablists - 1)));
	}

	registerCaption(index: number, caption: LightboxCaptionContent): () => void {
		untrack(() => this.captions.set(index, caption));
		return () =>
			untrack(() => {
				if (this.captions.get(index) === caption) this.captions.delete(index);
			});
	}

	/** Viewer index of the item with this `itemId`: mounted, or listed in `itemIds`. */
	indexOfItemId(itemId: string): number | undefined {
		void this.#keyedVersion;
		if ($effect.tracking()) this.#watchedItemIds.add(itemId);
		return this.#itemIndexById.get(itemId) ?? this.#listedIndexById?.get(itemId);
	}

	/** `itemId` of the item at this index: mounted, or listed in `itemIds`. */
	itemIdAt(index: number): string | undefined {
		void this.#keyedVersion;
		if ($effect.tracking()) this.#watchedIndexes.add(index);
		return this.#itemIdByIndex.get(index) ?? this.#props.itemIds?.[index];
	}

	/**
	 * Runs `change` on the item maps, then bumps `#keyedVersion` if it changed
	 * what a watched lookup of `itemId` or `index` returns. An item listed in
	 * `itemIds` at its own index changes nothing.
	 */
	#changeItems(itemId: string, index: number, change: () => void): void {
		untrack(() => {
			const before = { index: this.indexOfItemId(itemId), itemId: this.itemIdAt(index) };
			change();
			if (
				(this.#watchedItemIds.has(itemId) && this.indexOfItemId(itemId) !== before.index) ||
				(this.#watchedIndexes.has(index) && this.itemIdAt(index) !== before.itemId)
			) {
				this.#notifyKeyed();
			}
		});
	}

	/** Bumps `#keyedVersion` if a reaction looked up a trigger `reg` serves. */
	#notifyTriggerChange(reg: LightboxHandleTriggerRegistration): void {
		const watched = this.#watchedTriggerIds;
		if (watched.has(reg.itemId) || reg.overflowItemIds?.some((itemId) => watched.has(itemId))) {
			this.#notifyKeyed();
		}
	}

	/**
	 * Every reaction that read the version is stale after this, so the
	 * watched keys start over: each re-records what it reads when it reruns.
	 */
	#notifyKeyed(): void {
		this.#watchedItemIds.clear();
		this.#watchedIndexes.clear();
		this.#watchedTriggerIds.clear();
		untrack(() => (this.#keyedVersion += 1));
	}

	/**
	 * Item `itemId` registry — the other half of the trigger join. Registered
	 * from Item's effect, so during an open's pre-mount every item is known
	 * before the flush returns, and a pending `itemId` open resolves to its
	 * index (and re-renders at it) inside that same flush.
	 */
	registerItemId(itemId: string, index: number): () => void {
		this.#changeItems(itemId, index, () => {
			const prevIndex = this.#itemIndexById.get(itemId);
			if (DEV && prevIndex !== undefined && prevIndex !== index) {
				console.warn(
					`[ramka] Two Lightbox.Items share itemId "${itemId}" (indexes ${prevIndex} and ${index}). ` +
						'itemId must be unique within the gallery, or triggers cannot tell the items apart.'
				);
			}
			// The id the viewer is on, before this registration changes what an
			// index resolves to.
			const followedId = this.#props.value ?? this.#position.itemId;
			const previousActiveId = this.activeItemId;
			this.#itemIndexById.set(itemId, index);
			this.#itemIdByIndex.set(index, itemId);
			if (this.#pendingOpenItemId === itemId) {
				this.#pendingOpenItemId = null;
				this.#resolveOpenIndex(index, previousActiveId);
			} else if (
				followedId === undefined ? index === this.#position.index : itemId === followedId
			) {
				// The active item mounted after Root rendered, or moved (items were
				// inserted before it): stay on it.
				if (this.#position.index !== index || this.#position.itemId !== itemId) {
					this.#position = { index, itemId };
				}
			}
		});
		return () =>
			this.#changeItems(itemId, index, () => {
				if (this.#itemIndexById.get(itemId) === index) this.#itemIndexById.delete(itemId);
				if (this.#itemIdByIndex.get(index) === itemId) this.#itemIdByIndex.delete(index);
			});
	}

	#syncTrigger(reg: LightboxHandleTriggerRegistration): void {
		// The opening trigger's row remounted while open (virtualizer churn):
		// adopt the new element as the origin, so it keeps `aria-expanded`,
		// wins duplicate picks, and receives return focus.
		if (
			untrack(() => this.open) &&
			reg.element?.isConnected &&
			reg.itemId === this.#openingItemId &&
			!untrack(() => this.openingTriggerElement)?.isConnected
		) {
			untrack(() => (this.openingTriggerElement = reg.element));
			this.openingTriggerImage = reg.image;
		}
		if (reg.element) {
			if (reg.morphElement) this.triggerMorphElements.set(reg.element, reg.morphElement);
			else this.triggerMorphElements.delete(reg.element);
		}
		const add = (map: Map<string, LightboxHandleTriggerRegistration[]>, itemId: string) => {
			const regs = map.get(itemId);
			if (!regs) map.set(itemId, [reg]);
			else if (!regs.includes(reg)) regs.push(reg);
		};
		add(this.#keyedTriggers, reg.itemId);
		reg.overflowItemIds?.forEach((itemId) => add(this.#overflowTriggers, itemId));
		this.#notifyTriggerChange(reg);
	}

	#unsyncTrigger(reg: LightboxHandleTriggerRegistration): void {
		if (reg.element) this.triggerMorphElements.delete(reg.element);
		const remove = (map: Map<string, LightboxHandleTriggerRegistration[]>, itemId: string) => {
			const regs = map.get(itemId);
			if (!regs) return;
			const at = regs.indexOf(reg);
			if (at >= 0) regs.splice(at, 1);
			if (regs.length === 0) map.delete(itemId);
		};
		remove(this.#keyedTriggers, reg.itemId);
		reg.overflowItemIds?.forEach((itemId) => remove(this.#overflowTriggers, itemId));
		this.#notifyTriggerChange(reg);
	}

	/** Triggers inside the Root tree without a `handle` register here. */
	registerKeyedTrigger(reg: LightboxHandleTriggerRegistration): () => void {
		this.#syncTrigger(reg);
		return () => this.#unsyncTrigger(reg);
	}

	/** Re-sync a registration whose element / image / morph node changed. */
	touchKeyedTrigger(reg: LightboxHandleTriggerRegistration): void {
		this.#syncTrigger(reg);
	}

	/**
	 * Connected trigger for an item: its own first (preferring the one that
	 * opened the lightbox), then a "+N" stand-in.
	 */
	findTrigger(itemId: string): LightboxTriggerMatch | null {
		void this.#keyedVersion;
		if ($effect.tracking()) this.#watchedTriggerIds.add(itemId);
		const origin = this.openingTriggerElement;
		const own = pickTriggerRegistration(this.#keyedTriggers.get(itemId), origin);
		if (own?.element) return { element: own.element, image: own.image, standIn: false };
		const standIn = pickTriggerRegistration(this.#overflowTriggers.get(itemId), origin);
		return standIn?.element ? { element: standIn.element, image: null, standIn: true } : null;
	}

	/** The connected trigger of the open gallery's item at `index`, if any. */
	triggerAt(index: number): LightboxTriggerMatch | null {
		const itemId = this.itemIdAt(index);
		return itemId === undefined ? null : this.findTrigger(itemId);
	}

	/** The index whose trigger a close would land on right now. */
	resolveCloseTriggerIndex(): number {
		return resolveTriggerIndex(
			this.activeIndex,
			this.morphTo,
			this.openingTriggerIndex,
			(index) => this.triggerAt(index) !== null,
			Math.max(this.itemCount, this.#itemIdByIndex.size)
		);
	}

	/** The connected trigger the close morph would land on right now, if any. */
	resolveCloseTriggerElement(): HTMLElement | null {
		return this.triggerAt(this.resolveCloseTriggerIndex())?.element ?? null;
	}

	/**
	 * The same answer for Triggers' render state: every Trigger of the open
	 * gallery asks on each change, so it is resolved once per change.
	 */
	#closeTriggerElement = $derived.by(() => (this.open ? this.resolveCloseTriggerElement() : null));

	// ── Per-item reads of the active index ───────────────────────────────────
	// Triggers, Items and Thumbnails exist once per photo. Reading
	// `activeIndex` directly would rerun all of them on every step, so they
	// read through these and rerun only when their own answer changes: the
	// slides entering or leaving the preload window, the old and new active
	// item, the old and new close-morph trigger.
	readonly #indexReaders = new KeyedNotifier<number>();
	readonly #morphTargetReaders = new KeyedNotifier<HTMLElement>();
	/** The widest preload any reader asked about, so a step notifies every window edge. */
	#readRadius = 0;

	isActiveIndex(index: number): boolean {
		this.#indexReaders.track(index);
		return untrack(() => this.activeIndex) === index;
	}

	/** Distance from the active index, wrapped when looping. */
	distanceFromActive(index: number, preload: number): number {
		if (preload > this.#readRadius && Number.isFinite(preload)) this.#readRadius = preload;
		this.#indexReaders.track(index);
		const count = this.itemCount;
		const linear = Math.abs(index - untrack(() => this.activeIndex));
		return this.loop && count > 0 ? Math.min(linear, count - linear) : linear;
	}

	isMorphTarget(element: HTMLElement): boolean {
		this.#morphTargetReaders.track(element);
		return untrack(() => this.#closeTriggerElement) === element;
	}

	#notifyIndexesAround(index: number): void {
		const count = untrack(() => this.itemCount);
		for (let d = -this.#readRadius; d <= this.#readRadius; d += 1) {
			const at = index + d;
			this.#indexReaders.notify(at);
			if (count > 0 && (at < 0 || at >= count))
				this.#indexReaders.notify(((at % count) + count) % count);
		}
	}

	// ── Navigation ───────────────────────────────────────────────────────────

	/**
	 * `previousId` is the item the viewer was on, when the caller read it
	 * before changing the item maps (a registration can make the target index
	 * already resolve to the target id). Defaults to the current active id.
	 */
	setActiveIndex(index: number, source: NavigationSource, previousId?: string): void {
		// A user swipe owns the position while in flight: drop discrete nav.
		if (
			this.navigationLocked &&
			(source === 'keyboard' || source === 'thumbnail' || source === 'button')
		) {
			return;
		}
		untrack(() => {
			const itemId = this.itemIdAt(index);
			previousId ??= this.activeItemId;
			if (this.#position.index !== index || this.#position.itemId !== itemId) {
				this.#position = { index, itemId };
			}
			// Reported by identity: the same item at a new index is not a change.
			if (itemId !== undefined && itemId !== previousId) {
				this.#props.value = itemId;
				this.#props.onValueChange?.(itemId, { index, source });
			}
		});
	}

	/**
	 * Discrete navigation entry point for keyboard / Previous / Next: through
	 * a mounted ThumbnailStrip (so its track scrubs), else straight to the index.
	 */
	navigate(index: number, source: NavigationSource): void {
		if (this.thumbnailStripSelect) this.thumbnailStripSelect(index, source);
		else this.setActiveIndex(index, source);
	}

	/**
	 * Called whenever the Slides viewport registers, unregisters or re-measures,
	 * so scroll-linked chrome (ThumbnailStrip) can re-wire. Returns unsubscribe.
	 */
	subscribeSlidesViewport(listener: () => void): () => void {
		this.#slidesViewportListeners.add(listener);
		return () => this.#slidesViewportListeners.delete(listener);
	}

	/** Notify `subscribeSlidesViewport` listeners (called by Slides). */
	notifySlidesViewport(): void {
		this.#slidesViewportListeners.forEach((listener) => listener());
	}

	// ── Opening by `itemId` (Trigger click, `handle.open`) ──────────────────

	/**
	 * Open at the item with `requestedItemId` (the current item when omitted).
	 * `origin` is the clicked Trigger; without one the item's mounted trigger
	 * stands in, so the morph, placeholder and focus return still have an
	 * element.
	 */
	performOpen(
		requestedItemId?: string,
		options?: LightboxHandleOpenOptions,
		origin?: { element: HTMLElement | null; image: HTMLImageElement | null }
	): void {
		untrack(() => {
			let element = origin?.element ?? null;
			let image = origin?.image ?? null;
			// `handle.open()` without an id reopens at the current item.
			const itemId = requestedItemId ?? this.activeItemId;
			let resolvedIndex = itemId === undefined ? this.activeIndex : undefined;

			if (!element && itemId !== undefined) {
				const found = this.findTrigger(itemId);
				if (found) {
					element = found.element;
					image = found.image;
				}
			}
			this.#openingItemId = itemId ?? null;

			const nextPayload = options?.payload;
			const payloadChanged = nextPayload !== undefined && !Object.is(nextPayload, this.payload);
			if (nextPayload !== undefined) this.payload = nextPayload;

			// Reuse the mounted item's index when this payload's items are already
			// in the tree; otherwise wait for the item to register during the
			// pre-mount (see `registerItemId`). A new payload object can still
			// describe already-mounted items, so the pending open also falls back
			// to the item map once the mount has flushed (`#settlePendingOpen`).
			this.#pendingOpenItemId = null;
			this.resolvingOpen = false;
			if (resolvedIndex === undefined && itemId !== undefined) {
				const known = payloadChanged ? undefined : this.indexOfItemId(itemId);
				if (known !== undefined) {
					resolvedIndex = known;
				} else {
					this.#pendingOpenItemId = itemId;
					// Not mounted at all: the pre-mount renders at a stale index, so
					// keep it to empty slides until the item registers.
					if (!this.#itemIndexById.has(itemId)) this.resolvingOpen = true;
				}
			}

			const source: NavigationSource = origin ? 'trigger' : 'imperative';
			this.#pendingOpenSource = source;
			if (resolvedIndex !== undefined) {
				this.openingTriggerIndex = resolvedIndex;
				this.setActiveIndex(resolvedIndex, source);
			}

			if (element) {
				this.openingTriggerElement = element;
				this.openingTriggerImage = image;
			} else if (resolvedIndex !== undefined) {
				const found = this.triggerAt(resolvedIndex);
				this.openingTriggerElement = found?.element ?? null;
				this.openingTriggerImage = found?.image ?? null;
			} else {
				this.openingTriggerElement = null;
				this.openingTriggerImage = null;
			}

			if (this.viewTransition) prefetchMorphRuntime();
			prefetchZoomRuntime();
			this.setOpen(true);
		});
	}

	/** `handle.goTo(itemId)`. */
	goTo(itemId: string): void {
		const index = untrack(() => this.indexOfItemId(itemId));
		if (index !== undefined) {
			this.setActiveIndex(index, 'imperative');
		} else if (DEV) {
			console.warn(`[ramka] goTo: no mounted Lightbox.Item has itemId "${itemId}".`);
		}
	}

	#resolveOpenIndex(index: number, previousId: string | undefined = this.activeItemId): void {
		this.openingTriggerIndex = index;
		// Another gallery's item can sit at the active index: same index, new item.
		if (this.activeIndex !== index || previousId !== this.itemIdAt(index)) {
			this.setActiveIndex(index, this.#pendingOpenSource, previousId);
		}
		this.resolvingOpen = false;
	}

	/**
	 * A pending `itemId` open once the viewer's mount has flushed. Items that
	 * were already mounted (a reopen during the close fade, a new payload
	 * object describing the same images) never re-register, so resolve from
	 * the item map; if it has no match the item isn't there: stop waiting, so a
	 * later item can't take over the index.
	 */
	#settlePendingOpen(): void {
		untrack(() => {
			const pending = this.#pendingOpenItemId;
			if (pending !== null && this.mounted) {
				this.#pendingOpenItemId = null;
				const index = this.indexOfItemId(pending);
				if (index !== undefined) {
					this.#resolveOpenIndex(index);
				} else if (DEV) {
					console.warn(
						`[ramka] Lightbox opened for itemId "${pending}", but no mounted ` +
							'Lightbox.Item has that itemId. Render an Item with the same itemId for the payload you open.'
					);
				}
			}
			if (this.resolvingOpen && this.#pendingOpenItemId === null) this.resolvingOpen = false;
		});
	}

	/**
	 * The Root, as its Triggers see it. Triggers inside the Root read it from
	 * context; detached ones reach the same object through a bound handle.
	 */
	readonly host: LightboxHandleHost = this.#createHost();

	#createHost(): LightboxHandleHost {
		const state = this;
		return {
			open: (itemId, options) => state.performOpen(itemId, options),
			openFromTrigger: (reg, payload) =>
				state.performOpen(reg.itemId, { payload }, { element: reg.element, image: reg.image }),
			close: () => state.setOpen(false),
			goTo: (itemId) => state.goTo(itemId),
			get isOpen() {
				return state.open;
			},
			get viewTransition() {
				return state.viewTransition;
			},
			get activeIndex() {
				return state.activeIndex;
			},
			get activeItemId() {
				return state.activeItemId;
			},
			get morphTo() {
				return state.morphTo;
			},
			getItemIndex: (itemId) => state.indexOfItemId(itemId) ?? -1,
			get openingElement() {
				return state.openingTriggerElement;
			},
			isActiveIndex: (index) => state.isActiveIndex(index),
			isMorphTarget: (element) => state.isMorphTarget(element),
			get contentId() {
				return `${state.baseId}-content`;
			},
			syncTrigger: (reg) => state.#syncTrigger(reg),
			unsyncTrigger: (reg) => state.#unsyncTrigger(reg)
		};
	}

	/**
	 * Bind this Root as `handle`'s host, so Triggers using the handle (detached
	 * or not) register with this Root. Returns the unbind.
	 */
	bindHandle(handle: AnyLightboxHandle): () => void {
		return bindLightboxHandle(handle, this.host);
	}

	// ── `scrollTriggerIntoView` ──────────────────────────────────────────────

	/**
	 * Ask the consumer to remount the active item's trigger. `null` when
	 * nothing was requested (the active item has no itemId, or `reveal`
	 * returned `false`); otherwise what `reveal` returned.
	 */
	#requestReveal(
		reveal: ScrollTriggerReveal,
		reason: ScrollTriggerMoment,
		signal: AbortSignal
	): { wait: Promise<unknown> | null } | null {
		const index = this.activeIndex;
		const itemId = this.itemIdAt(index);
		if (itemId === undefined) return null;
		const result = reveal({ itemId, index, payload: this.payload, reason, signal });
		if (result === false) return null;
		return { wait: result && typeof result.then === 'function' ? result : null };
	}

	/**
	 * `scrollTriggerIntoView` while open: scroll the close target into view, or
	 * ask the moment's `reveal` to bring it back when it isn't mounted.
	 */
	#scrollTriggerForMoment(moment: 'onChange' | 'onOpenComplete'): void {
		untrack(() => {
			const scroll = resolveScrollTriggerOption(this.#props.scrollTriggerIntoView, moment);
			if (!scroll) return;
			const el = this.resolveCloseTriggerElement();
			if (el) {
				scrollTriggerEl(el, scroll);
				return;
			}
			if (!scroll.reveal) return;
			this.#openRevealAbort?.abort();
			const controller = new AbortController();
			this.#openRevealAbort = controller;
			this.#requestReveal(scroll.reveal, moment, controller.signal);
		});
	}

	// ── Open / close ─────────────────────────────────────────────────────────

	#willUseViewTransition(): boolean {
		return this.viewTransition && supportsViewTransitions() && !isLowEndDevice();
	}

	/**
	 * Open or close. A close whose trigger isn't mounted first asks the
	 * `onClose` option's `reveal` for it, and a morphing close waits for the
	 * revealed trigger to hold still. Repeat closes while waiting join that wait.
	 */
	setOpen(nextOpen: boolean, options?: LightboxCloseOptions): void {
		untrack(() => {
			if (!nextOpen && this.#revealWait) return;
			this.#revealWait?.abort();
			this.#revealWait = null;
			if (nextOpen || !this.open || this.resolveCloseTriggerElement()) {
				this.#setOpenNow(nextOpen, options);
				return;
			}
			const controller = new AbortController();
			const reveal = resolveScrollTriggerOption(
				this.#props.scrollTriggerIntoView,
				'onClose'
			)?.reveal;
			const request = reveal ? this.#requestReveal(reveal, 'onClose', controller.signal) : null;
			// Only the morph needs the trigger on screen this instant; the fade
			// path just reveals it, and focus return finds it once it mounts.
			if (!request || !this.#willUseViewTransition()) {
				this.#setOpenNow(false, options);
				return;
			}
			this.#revealWait = controller;
			const finish = () => {
				if (controller.signal.aborted) return;
				this.#revealWait = null;
				this.#setOpenNow(false, options);
			};
			// The morph needs its runtime anyway; a failed load just closes.
			const wait = () =>
				loadMorphRuntime().then(
					(runtime) =>
						runtime.waitForStableTrigger(
							() => this.resolveCloseTriggerElement(),
							controller.signal,
							finish
						),
					finish
				);
			if (request.wait) request.wait.then(wait, wait);
			else void wait();
		});
	}

	#setOpenNow(nextOpen: boolean, options?: LightboxCloseOptions): void {
		this.#closeGen += 1;
		this.#closeFocusVisible = nextOpen ? undefined : options?.focusVisible;
		this.#beforeOpenAbort?.abort();
		this.#beforeOpenAbort = null;
		this.#lastInternalOpen = nextOpen;

		if (nextOpen) {
			this.openTransitionPending = true;
			this.#closeFocusItemId = null;
			// Request Zoom with the open rather than waiting for Zoom to mount,
			// so gestures are live as early as the network allows.
			prefetchZoomRuntime();
		} else {
			this.#settleOpenTransition();
			this.#notifyBeforeClose();
			this.#closeFocusItemId = this.itemIdAt(this.resolveCloseTriggerIndex()) ?? null;
			// An open still waiting for its item (its mount never happened) ends
			// here, so it can't resolve into a later, unrelated open.
			this.#pendingOpenItemId = null;
			this.resolvingOpen = false;
		}

		if (!this.#willUseViewTransition()) {
			this.#runWithoutViewTransition(nextOpen);
			return;
		}

		const gen = this.#closeGen;
		const startMorph = (runtime: NonNullable<ReturnType<typeof getMorphRuntimeSync>>) => {
			if (this.#closeGen !== gen) return;
			runtime.ensureVtStructuralStyles();
			this.#morph ??= runtime.createViewTransitionMorph(this.#morphHost());
			if (nextOpen) this.#morph.open();
			else this.#morph.close();
		};
		const runtime = getMorphRuntimeSync();
		if (runtime) {
			startMorph(runtime);
		} else {
			void loadMorphRuntime().then(startMorph, (error: unknown) => {
				// Chunk never arrived — degrade so the click still opens.
				if (this.#closeGen !== gen) return;
				if (DEV) {
					console.warn(
						'Lightbox: the view-transition runtime failed to load; opening without the morph.',
						error
					);
				}
				this.#runWithoutViewTransition(nextOpen);
			});
		}
	}

	#setOpenValue(open: boolean) {
		this.#props.open = open;
		this.#props.onOpenChange?.(open);
	}

	#runWithoutViewTransition(nextOpen: boolean) {
		const gen = this.#closeGen;
		if (nextOpen) {
			this.mounted = true;
			this.#lockScroll();
			this.#setOpenValue(true);
			// The mount flushes after this task; a pending `itemId` open that no
			// registration resolved settles once it has.
			void tick().then(() => {
				if (this.#closeGen === gen) this.#settlePendingOpen();
			});
			// Wait a frame for the enter animation to register, then settle.
			requestAnimationFrame(() => {
				if (this.#closeGen !== gen) return;
				runAfterAnimations(
					this.dialogElement,
					() => this.#closeGen === gen,
					() => {
						this.#scrollTriggerForMoment('onOpenComplete');
						this.#settleOpenTransition();
						this.#props.onOpenChangeComplete?.(true);
					}
				);
			});
			return;
		}
		const closeTrigger = this.triggerAt(this.resolveCloseTriggerIndex())?.element;
		const closeScroll = resolveScrollTriggerOption(this.#props.scrollTriggerIntoView, 'onClose');
		if (closeScroll) scrollTriggerEl(closeTrigger, closeScroll);
		this.#setOpenValue(false);
		// Keep the tree mounted until the consumer's exit transition finishes.
		runAfterAnimations(
			this.dialogElement,
			() => this.#closeGen === gen,
			() => {
				this.mounted = false;
				this.#unlockScroll();
				requestAnimationFrame(() => this.#focusReturnTarget(closeTrigger));
				this.#props.onOpenChangeComplete?.(false);
			}
		);
	}

	/** The morph engine's live view of this lightbox (see `MorphHost`). */
	#morphHost(): MorphHost {
		// Getters close over `state`, so the engine always reads current values.
		const state = this;
		return {
			get scrollTriggerIntoView() {
				return state.#props.scrollTriggerIntoView;
			},
			get decodeMaxWait() {
				const wait = state.#props.awaitImageDecode;
				if (wait === false) return 0;
				return wait === true ? DEFAULT_DECODE_MAX_WAIT : Math.max(0, wait);
			},
			get onBeforeOpen() {
				return state.#props.onBeforeOpen;
			},
			get beforeOpenAbort() {
				return state.#beforeOpenAbort;
			},
			set beforeOpenAbort(controller) {
				state.#beforeOpenAbort = controller;
			},
			triggerAt: (index) => state.triggerAt(index),
			resolveCloseTriggerIndex: () => state.resolveCloseTriggerIndex(),
			triggerMorphElements: state.triggerMorphElements,
			itemMorphElements: state.itemMorphElements,
			get activeItemElement() {
				return state.activeItemElement;
			},
			get destinationMorphElement() {
				return state.destinationMorphElement;
			},
			get openingTriggerIndex() {
				return state.openingTriggerIndex;
			},
			get openingTriggerElement() {
				return state.openingTriggerElement;
			},
			get transitionPreset() {
				return state.transitionPreset;
			},
			get closeGen() {
				return state.#closeGen;
			},
			// VT open is split: mount hidden before startViewTransition (heavy
			// work off the render-suppressed path), reveal inside the callback.
			// The mount is flushed here so a pending `itemId` open that no
			// registration resolved settles before the engine reads the item.
			commitPrepare: () => {
				state.mounted = true;
				state.preparing = true;
				flushSync();
				state.#settlePendingOpen();
			},
			commitReveal: () => {
				state.preparing = false;
				state.mounted = true;
				// Lock at reveal so the scrollbar reflow is masked by the morph;
				// the selection guard waits for onOpenComplete.
				state.#lockScroll({ deferSelectionGuard: true });
				state.#setOpenValue(true);
			},
			commitAbortPrepare: () => {
				state.preparing = false;
				state.mounted = false;
			},
			commitClose: () => {
				state.#setOpenValue(false);
				// Android Chrome: keep mounted (hidden) until `finished` — an
				// unmount inside the callback aborts the morph. Elsewhere unmount
				// now so fixed chrome only exists in the old root snapshot.
				if (isAndroidBlinkSnapshotRoot()) state.preparing = true;
				else state.mounted = false;
			},
			scrollTriggerOnOpenComplete: () => state.#scrollTriggerForMoment('onOpenComplete'),
			onOpenComplete: () => {
				state.#applySelectionGuard();
				state.#settleOpenTransition();
				state.#props.onOpenChangeComplete?.(true);
			},
			onCloseComplete: (triggerEl) => {
				state.#unlockScroll();
				state.preparing = false;
				state.mounted = false;
				if (shouldYieldBeforeCapture()) {
					requestAnimationFrame(() => state.#focusReturnTarget(triggerEl));
				} else {
					state.#focusReturnTarget(triggerEl);
				}
				state.#props.onOpenChangeComplete?.(false);
			},
			get activeZoom() {
				return state.activeZoom;
			}
		};
	}

	#settleOpenTransition() {
		this.openTransitionPending = false;
	}

	#notifyBeforeClose() {
		this.#props.onBeforeClose?.({
			destination: findDestinationMorphTarget(
				this.activeItemElement,
				this.itemMorphElements,
				this.destinationMorphElement
			)
		});
	}

	/**
	 * Restore focus to the close target, honoring the pending focus-visible
	 * hint. When that trigger unmounted (or remounted as a new element) during
	 * the close, the item's current trigger takes it, then the opening one.
	 */
	#focusReturnTarget(target: HTMLElement | null | undefined) {
		let el = target?.isConnected ? target : null;
		const closeItemId = this.#closeFocusItemId;
		const origin = untrack(() => this.openingTriggerElement);
		if (!el && closeItemId !== null) {
			el =
				(
					pickTriggerRegistration(this.#keyedTriggers.get(closeItemId), origin) ??
					pickTriggerRegistration(this.#overflowTriggers.get(closeItemId), origin)
				)?.element ?? null;
		}
		if (!el && origin?.isConnected) el = origin;
		this.#closeFocusItemId = null;
		// Don't pin a row the virtualizer already removed until the next open.
		if (!origin?.isConnected) {
			this.openingTriggerElement = null;
			this.openingTriggerImage = null;
		}
		const focusVisible = this.#closeFocusVisible;
		this.#closeFocusVisible = undefined;
		if (!el) return;
		const options: FocusOptions & { focusVisible?: boolean } = { preventScroll: true };
		if (focusVisible !== undefined) options.focusVisible = focusVisible;
		el.focus(options);
	}

	// ── Scroll lock + selection guard ────────────────────────────────────────

	/**
	 * iOS Safari can select the page behind an open lightbox during touch
	 * gestures. Touch devices only: `user-select` is inherited, so writing it
	 * on <html> restyles the whole document.
	 */
	#applySelectionGuard() {
		if (this.#selectionGuardCleanup || !this.#scrollLockCleanup) return;
		if (typeof navigator === 'undefined' || !(navigator.maxTouchPoints > 0)) return;
		const html = document.documentElement;
		const originalUserSelect = html.style.userSelect;
		const originalWebkit = html.style.getPropertyValue('-webkit-user-select');
		html.style.userSelect = 'none';
		html.style.setProperty('-webkit-user-select', 'none');
		this.#selectionGuardCleanup = () => {
			html.style.userSelect = originalUserSelect;
			if (originalWebkit) html.style.setProperty('-webkit-user-select', originalWebkit);
			else html.style.removeProperty('-webkit-user-select');
		};
	}

	#lockScroll(options?: { deferSelectionGuard?: boolean }) {
		if (this.#scrollLockCleanup || typeof document === 'undefined') return;
		const html = document.documentElement;
		const body = document.body;
		// Compensate the classic scrollbar's width (inline-end in LTR and RTL)
		// so locking doesn't shift the page sideways.
		const scrollbarWidth = Math.max(0, window.innerWidth - html.clientWidth);
		const originalOverflow = html.style.overflow;
		const originalPadding = body.style.paddingInlineEnd;
		html.style.overflow = 'hidden';
		if (scrollbarWidth > 0) {
			const current = parseFloat(window.getComputedStyle(body).paddingInlineEnd) || 0;
			body.style.paddingInlineEnd = `${current + scrollbarWidth}px`;
		}
		this.#scrollLockCleanup = () => {
			html.style.overflow = originalOverflow;
			body.style.paddingInlineEnd = originalPadding;
		};
		if (!options?.deferSelectionGuard) this.#applySelectionGuard();
	}

	#unlockScroll() {
		this.#selectionGuardCleanup?.();
		this.#selectionGuardCleanup = null;
		this.#scrollLockCleanup?.();
		this.#scrollLockCleanup = null;
	}
}

const [getContext, setContext, hasContext] = createContext<LightboxState>();

export { setContext as setLightboxContext };

/** The enclosing `Lightbox.Root`'s state. Throws outside a Root. */
export function getLightboxContext(): LightboxState {
	if (!hasContext()) {
		throw new Error('Lightbox compound components must be used within a Lightbox.Root');
	}
	return getContext();
}

/** The enclosing Root's state, or `undefined` (a detached Trigger with a handle). */
export function getOptionalLightboxContext(): LightboxState | undefined {
	return hasContext() ? getContext() : undefined;
}

/**
 * Payload of the current open (the opening Trigger's `payload`, or
 * `handle.open(itemId, { payload })`), for viewer parts rendered inside a
 * `Lightbox.Root` that serves many galleries. `current` is reactive and
 * changes only when an open brings a new payload — never on navigation, zoom
 * or close.
 */
export function getLightboxPayload<Payload = unknown>(): { readonly current: Payload | undefined } {
	if (!hasContext()) {
		throw new Error('getLightboxPayload must be used within a Lightbox.Root');
	}
	const state = getContext();
	return {
		get current() {
			return state.payload as Payload | undefined;
		}
	};
}
