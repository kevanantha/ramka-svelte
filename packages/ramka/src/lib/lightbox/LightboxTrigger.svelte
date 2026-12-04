<script lang="ts" module>
	import { createContext, type Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import type { LightboxHandle } from './lightbox-handle.svelte';

	/** Direction(s) in which the trigger↔item morph crossfades snapshots. */
	export type LightboxCrossfade = 'open' | 'close' | 'both';

	/**
	 * Values handed to a trigger's `children` snippet. Attaching them is how a
	 * consumer designates the trigger's image and morph element — no DOM guessing.
	 */
	export interface LightboxTriggerRenderState {
		/**
		 * `{@attach image}` on the trigger's `<img>`. Its decoded `currentSrc`
		 * bridges the open morph as the destination's placeholder.
		 */
		image: Attachment<HTMLImageElement>;
		/**
		 * Optional. `{@attach morph}` on the element that should morph, when it
		 * isn't the whole trigger (say, the image inside a captioned card).
		 */
		morph: Attachment<HTMLElement>;
		/** Whether the lightbox is open and this trigger opened it. */
		open: boolean;
		/** Whether this trigger's item is the active item. */
		active: boolean;
	}

	/**
	 * Every Trigger prop. The exported `LightboxTriggerProps` makes `payload`
	 * required once the handle declares a payload type.
	 */
	export interface LightboxTriggerAllProps<Payload = unknown> extends Omit<
		HTMLButtonAttributes,
		'children'
	> {
		/**
		 * The item this trigger opens: the `itemId` of a `Lightbox.Item`. Only
		 * triggers whose `itemId` is in the open gallery take part in the morph,
		 * placeholders and `morphTo`, so one Root can serve many galleries.
		 */
		itemId: string;
		/**
		 * Items this trigger stands in for without opening them, for grids whose
		 * visible tiles aren't simply the first photos (a curated "Show all
		 * photos" tile). While one of them is active the close morph lands on
		 * this trigger, crossfading since the tile shows a different photo; an
		 * item's own trigger always wins. A "+N" tile after the first photos
		 * doesn't need this: `morphTo="closest"` already lands on it.
		 */
		overflowItemIds?: readonly string[];
		/**
		 * Data for the gallery this trigger opens, read in the viewer with
		 * `getLightboxPayload()`. Pass whatever the viewer needs — the full image
		 * list, or just an id to look it up by. Required when the handle declares
		 * a payload type (`createHandle<Payload>()`), so a trigger can't silently
		 * reopen the previous gallery.
		 */
		payload?: Payload;
		/**
		 * Handle from `Lightbox.createHandle()`. Pass the same handle as Root to
		 * use this Trigger outside the Root tree (detached triggers).
		 */
		handle?: LightboxHandle<Payload>;
		/**
		 * Crossfade trigger and item snapshots during the morph. Omit for a
		 * hard-cut morph (trigger and item show the same image).
		 */
		crossfade?: LightboxCrossfade;
		/** Content; the snippet receives `image` / `morph` / `open` / `active`. */
		children?: Snippet<[LightboxTriggerRenderState]>;
		/**
		 * Render the trigger as an `<a href>` instead of a `<button>`, so the
		 * item has a real URL: Cmd/Ctrl/Shift/Alt-click and middle-click open it
		 * elsewhere the browser's way, without opening the lightbox. A plain
		 * click opens the lightbox and does not follow the link; its default is
		 * prevented before your `onclick` runs, so `event.defaultPrevented` there
		 * tells the two apart (e.g. to shallow-route only when the viewer opens).
		 */
		href?: string;
		/** Bindable reference to the trigger element (`<a>` when `href` is set). */
		ref?: HTMLButtonElement | HTMLAnchorElement | null;
	}

	export type LightboxTriggerProps<Payload = unknown> = unknown extends Payload
		? LightboxTriggerAllProps<Payload>
		: LightboxTriggerAllProps<Payload> & { payload: Payload };

	const [getTriggerContext, setTriggerContext, hasTriggerContext] =
		createContext<LightboxTriggerRenderState>();

	/** The enclosing Trigger's render state, for nested wrappers, or `undefined`. */
	export function getLightboxTriggerContext(): LightboxTriggerRenderState | undefined {
		return hasTriggerContext() ? getTriggerContext() : undefined;
	}

	const OPEN_BIT = 1;
	const ACTIVE_BIT = 2;
	const MORPH_TARGET_BIT = 4;
</script>

<script lang="ts" generics="Payload = unknown">
	import { untrack } from 'svelte';
	import { BROWSER, DEV } from 'esm-env';
	import { getOptionalLightboxContext } from './lightbox-state.svelte';
	import {
		getLightboxHandleHost,
		registerHandleTrigger,
		touchHandleTrigger,
		type LightboxHandleTriggerRegistration
	} from './lightbox-handle.svelte';
	import { prefetchMorphRuntime } from './lightbox-morph-loader';
	import { prefetchZoomRuntime } from './lightbox-zoom-loader';
	import { prefetchPullRuntime } from './lightbox-pull-loader';
	import { ensureLibrarySheet } from './vt-style-sheets';
	import { MORPH_TARGET_HIDE_CSS, MORPH_TARGET_HIDE_MARKER } from './morph-target-hide';
	import { LightboxTriggerDataAttributes } from './lightbox-data-attributes';

	let {
		itemId,
		overflowItemIds,
		payload,
		handle,
		crossfade,
		children,
		href,
		ref = $bindable(null),
		onclick,
		onpointerenter,
		onfocus,
		onpointerdown,
		...rest
	}: LightboxTriggerProps<Payload> = $props();

	// Triggers never write the Root's index maps: the Root joins them to items
	// by `itemId`, through its host — reached via `handle`, or the enclosing
	// Root when there is none.
	const enclosing = getOptionalLightboxContext();
	if (!enclosing && !untrack(() => handle)) {
		throw new Error(
			'Lightbox.Trigger must be used within a Lightbox.Root, or passed a handle from Lightbox.createHandle()'
		);
	}
	if (DEV && typeof untrack(() => itemId) !== 'string') {
		console.error(
			'[ramka] Lightbox.Trigger needs an `itemId`: the `itemId` of the Lightbox.Item it opens.'
		);
	}
	const host = $derived(handle ? getLightboxHandleHost(handle) : (enclosing?.host ?? null));

	const element = $derived(ref);
	let imageNode = $state.raw<HTMLImageElement | null>(null);
	let morphNode = $state.raw<HTMLElement | null>(null);

	// Triggers are an O(n) population (one per grid tile, or thousands in a
	// feed), so each derives one packed primitive off the Root's host: a change
	// (open, navigation, a trigger or item registering) re-renders only the
	// triggers whose own bits flipped. A trigger is "open" only while the
	// viewer it opened is up. Elements (not indexes) decide morph target and
	// opener, so duplicate triggers of one item stay apart.
	const bits = $derived.by(() => {
		if (!host?.isOpen) return 0;
		// Server render: items register in effects, which never run there, so
		// compare against the Root's active `itemId`. The active trigger stamps
		// itself as the morph target (`origin` has no opening trigger on a fresh
		// page, and no trigger is the opener).
		if (!BROWSER) {
			if (handle || host.activeItemId !== itemId) return 0;
			return ACTIVE_BIT | (host.morphTo === 'origin' ? 0 : MORPH_TARGET_BIT);
		}
		const resolved = host.getItemIndex(itemId);
		if (resolved < 0) return 0;
		const el = element;
		return (
			(host.activeIndex === resolved ? ACTIVE_BIT : 0) |
			(el && host.morphTargetElement === el ? MORPH_TARGET_BIT : 0) |
			(el && host.openingElement === el ? OPEN_BIT : 0)
		);
	});
	const open = $derived((bits & OPEN_BIT) !== 0);
	const active = $derived((bits & ACTIVE_BIT) !== 0);
	const morphTarget = $derived((bits & MORPH_TARGET_BIT) !== 0);

	// Content key, not the array: consumers pass a fresh array every render.
	const overflowKey = $derived(overflowItemIds?.join('\u0000') ?? '');

	// Register with the handle's Root, or with the enclosing Root. The
	// registration object is mutated in place as the nodes attach (below).
	const uid = $props.id();
	let registration: LightboxHandleTriggerRegistration | null = null;
	$effect.pre(() => {
		const h = handle;
		const reg: LightboxHandleTriggerRegistration = {
			id: uid,
			itemId,
			overflowItemIds: overflowKey ? overflowKey.split('\u0000') : undefined,
			element: untrack(() => element),
			image: untrack(() => imageNode),
			morphElement: untrack(() => morphNode)
		};
		registration = reg;
		const unregister = untrack(() =>
			h ? registerHandleTrigger(h, reg) : enclosing?.registerKeyedTrigger(reg)
		);
		return () => {
			if (registration === reg) registration = null;
			if (unregister) untrack(unregister);
		};
	});
	$effect.pre(() => {
		const h = handle;
		// Read every tracked node before bailing, so later changes re-sync.
		const nodes = { element, image: imageNode, morphElement: morphNode };
		void itemId;
		void overflowKey;
		const reg = registration;
		if (!reg) return;
		if (
			reg.element === nodes.element &&
			reg.image === nodes.image &&
			reg.morphElement === nodes.morphElement
		) {
			return;
		}
		Object.assign(reg, nodes);
		untrack(() => (h ? touchHandleTrigger(h, reg) : enclosing?.touchKeyedTrigger(reg)));
	});

	// Hydration hand-off: the server stamped `data-morph-target` on the root
	// (see `serverMorphTarget`). Clear it; the next effect stamps the element
	// the client resolved, which may be a `morph` node inside.
	$effect(() => {
		element?.removeAttribute(LightboxTriggerDataAttributes.morphTarget);
	});

	// `data-morph-target` on the resolved morph element hides the trigger
	// while the viewer covers it (the injected sheet below fades it).
	$effect(() => {
		const target = morphNode ?? element;
		if (!target || !morphTarget) return;
		target.setAttribute(LightboxTriggerDataAttributes.morphTarget, '');
		return () => target.removeAttribute(LightboxTriggerDataAttributes.morphTarget);
	});

	$effect(() => {
		ensureLibrarySheet(MORPH_TARGET_HIDE_MARKER, () => MORPH_TARGET_HIDE_CSS);
	});

	const image: Attachment<HTMLImageElement> = (node) => {
		imageNode = node;
		return () => {
			if (imageNode === node) imageNode = null;
		};
	};

	const morph: Attachment<HTMLElement> = (node) => {
		morphNode = node;
		return () => {
			if (morphNode === node) morphNode = null;
		};
	};

	// Intent warm-up: hover, focus and pointerdown all prefetch the engines.
	// Event-time host read — config, not render state.
	function warmEngines() {
		if (host?.viewTransition) prefetchMorphRuntime();
		prefetchZoomRuntime();
		prefetchPullRuntime();
	}

	/** A click the browser should handle: new tab, new window, download. */
	function isModifiedClick(event: MouseEvent): boolean {
		return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
	}

	// Typed as the button handlers the props declare, so the consumer's run
	// with the same event (`<svelte:element>` leaves its handlers untyped).
	const handleClick: HTMLButtonAttributes['onclick'] = (event) => {
		const linkHandoff = href !== undefined && isModifiedClick(event);
		if (href !== undefined && !linkHandoff) event.preventDefault();
		onclick?.(event);
		if (!linkHandoff) openLightbox();
	};
	const handlePointerEnter: HTMLButtonAttributes['onpointerenter'] = (event) => {
		onpointerenter?.(event);
		warmEngines();
	};
	const handleFocus: HTMLButtonAttributes['onfocus'] = (event) => {
		onfocus?.(event);
		warmEngines();
	};
	const handlePointerDown: HTMLButtonAttributes['onpointerdown'] = (event) => {
		onpointerdown?.(event);
		warmEngines();
	};

	// Open through the Root's host, with this element as the morph origin.
	function openLightbox() {
		const reg = registration;
		if (host && reg) host.openFromTrigger(reg, payload);
		// Unbound handle: let it warn.
		else handle?.open(itemId, { payload });
	}

	const renderState: LightboxTriggerRenderState = {
		image,
		morph,
		get open() {
			return open;
		},
		get active() {
			return active;
		}
	};
	setTriggerContext(renderState);

	// SERVER PAINT ONLY: a server-rendered open lightbox would otherwise paint
	// its active trigger un-hidden until hydration. The trigger root is the
	// best stand-in the server knows about (a `morph` node only attaches on the
	// client); the hand-off effect above clears it after hydration and the
	// morph-target effect puts it on the resolved element before the next paint.
	// Server-only: on the client the key must not exist at all. Svelte strips an
	// `undefined` attribute whenever it re-applies the element's attributes,
	// which would erase the one the effect above set.
	const serverMorphTarget = $derived(
		!BROWSER && morphTarget ? { [LightboxTriggerDataAttributes.morphTarget]: '' } : {}
	);
</script>

<svelte:element
	this={href === undefined ? 'button' : 'a'}
	bind:this={ref}
	type={href === undefined ? 'button' : undefined}
	{href}
	aria-haspopup="dialog"
	aria-expanded={open}
	aria-controls={open ? host?.contentId : undefined}
	data-ramka-trigger=""
	data-popup-open={open ? '' : undefined}
	data-active={active ? '' : undefined}
	data-crossfade={crossfade}
	{...serverMorphTarget}
	{...rest}
	onclick={handleClick}
	onpointerenter={handlePointerEnter}
	onfocus={handleFocus}
	onpointerdown={handlePointerDown}
>
	{@render children?.(renderState)}
</svelte:element>
