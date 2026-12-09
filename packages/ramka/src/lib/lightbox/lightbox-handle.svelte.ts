/**
 * Imperative handle for Lightbox.
 *
 * `createHandle()` returns a stable object you pass to `Lightbox.Root` (and
 * optionally to detached `Lightbox.Trigger`s) for programmatic control.
 *
 * The original keeps a version counter and a listener set so detached
 * Triggers can `useSyncExternalStore` the Root's state. Here the bound host is
 * `$state`, and what it exposes are live reads of the Root's reactive state,
 * so a detached Trigger (or any markup reading `handle.isOpen`) just
 * re-renders when they change.
 */
import { DEV } from 'esm-env';

export interface LightboxHandleOpenOptions<Payload = unknown> {
	/**
	 * Data for this open, read in the viewer with `getLightboxPayload()`.
	 * Committed in the same synchronous pre-mount as the viewer, so the items
	 * it describes exist before the morph captures anything. Omit to keep the
	 * current payload.
	 */
	payload?: Payload;
}

export interface LightboxHandle<Payload = unknown> {
	/**
	 * Open the lightbox at the `Lightbox.Item` with this `itemId` (or at the
	 * current item when omitted). The item's position is resolved once the
	 * payload's items mount, and the open morphs from that item's mounted
	 * Trigger, if any.
	 *
	 * Call from an event handler or effect, not while rendering.
	 */
	open(itemId?: string, options?: LightboxHandleOpenOptions<Payload>): void;
	/** Close the lightbox. */
	close(): void;
	/** Navigate to the mounted `Lightbox.Item` with this `itemId` (source: `imperative`). Does not open. */
	goTo(itemId: string): void;
	/** Whether the bound Root is currently open. Reactive. */
	readonly isOpen: boolean;
}

/** Trigger snapshot registered with a Root (directly, or through a handle). */
export interface LightboxHandleTriggerRegistration {
	id: string;
	/** The item this trigger opens; resolves to a position through Root's items. */
	itemId: string;
	/** Items this trigger stands in for without opening them (Trigger `overflowItemIds`). */
	overflowItemIds?: readonly string[];
	element: HTMLElement | null;
	image: HTMLImageElement | null;
	morphElement: HTMLElement | null;
}

/**
 * A Root, as its Triggers see it: the same object for Triggers inside the
 * Root and for detached ones reaching it through a handle. Every read is a
 * live read of the Root's reactive state.
 */
export interface LightboxHandleHost {
	open: (itemId?: string, options?: LightboxHandleOpenOptions) => void;
	/** Open from a Trigger's registration (its element is the morph origin). */
	openFromTrigger: (reg: LightboxHandleTriggerRegistration, payload: unknown) => void;
	close: () => void;
	goTo: (itemId: string) => void;
	readonly isOpen: boolean;
	/** Whether the view-transition morph is enabled (drives trigger warm-up). */
	readonly viewTransition: boolean;
	readonly activeIndex: number;
	/** `itemId` of the active item, as known without any Item mounted (server render). */
	readonly activeItemId: string | undefined;
	readonly morphTo: 'active' | 'origin' | 'closest';
	/** Viewer index of the item with this `itemId`, or -1. */
	getItemIndex: (itemId: string) => number;
	/** Trigger element that opened the lightbox, if any. */
	readonly openingElement: HTMLElement | null;
	/**
	 * Whether `index` is the active index. A reaction reading it reruns only
	 * when its own answer changes, not on every navigation.
	 */
	isActiveIndex: (index: number) => boolean;
	/** Whether the close morph would land on `element` right now; reruns readers like `isActiveIndex`. */
	isMorphTarget: (element: HTMLElement) => boolean;
	/** DOM id of the dialog, for `aria-controls`. */
	readonly contentId: string;
	syncTrigger: (reg: LightboxHandleTriggerRegistration) => void;
	unsyncTrigger: (reg: LightboxHandleTriggerRegistration) => void;
}

class HandleState {
	host = $state.raw<LightboxHandleHost | null>(null);
	readonly triggers = new Map<string, LightboxHandleTriggerRegistration>();
}

/** A handle of any payload type: the registry below never reads the payload. */
export type AnyLightboxHandle = LightboxHandle<any>;

const handleStates = new WeakMap<AnyLightboxHandle, HandleState>();

function getHandleState(handle: AnyLightboxHandle): HandleState {
	const state = handleStates.get(handle);
	if (!state) throw new Error('Invalid Lightbox handle');
	return state;
}

function warnUnbound(method: string) {
	if (DEV) {
		console.warn(
			`LightboxHandle.${method}() was called before a Lightbox.Root with this handle was mounted.`
		);
	}
}

/**
 * Creates a new handle to control a Lightbox imperatively and to associate
 * detached Triggers with a Root.
 *
 * Pass a `Payload` type when one Root serves many galleries (a chat feed, a
 * search grid): each Trigger carries the payload for the gallery it opens,
 * and the viewer reads it with `getLightboxPayload()`.
 *
 * @example
 * const lightbox = Lightbox.createHandle();
 *
 * <Lightbox.Trigger handle={lightbox} itemId="hero">…</Lightbox.Trigger>
 * <Lightbox.Root handle={lightbox}>…</Lightbox.Root>
 *
 * lightbox.open('hero');
 *
 * @example
 * const viewer = Lightbox.createHandle<Message>();
 *
 * <Lightbox.Trigger handle={viewer} itemId={photo.id} payload={message}>…</Lightbox.Trigger>
 * <Lightbox.Root handle={viewer}>
 *   <Viewer />
 * </Lightbox.Root>
 *
 * // Viewer.svelte
 * const message = getLightboxPayload<Message>();
 * {#each message.current?.images ?? [] as photo, i (photo.id)}
 *   <Lightbox.Item itemId={photo.id} index={i}>…</Lightbox.Item>
 * {/each}
 */
export function createHandle<Payload = unknown>(): LightboxHandle<Payload> {
	const state = new HandleState();
	const handle: LightboxHandle<Payload> = {
		open(itemId, options) {
			if (!state.host) return warnUnbound('open');
			state.host.open(itemId, options);
		},
		close() {
			if (!state.host) return warnUnbound('close');
			state.host.close();
		},
		goTo(itemId) {
			if (!state.host) return warnUnbound('goTo');
			state.host.goTo(itemId);
		},
		get isOpen() {
			return state.host?.isOpen ?? false;
		}
	};
	handleStates.set(handle, state);
	return handle;
}

/** @internal Bind a mounted Root as the host for this handle. Returns the unbind. */
export function bindLightboxHandle(
	handle: AnyLightboxHandle,
	host: LightboxHandleHost
): () => void {
	const state = getHandleState(handle);
	if (DEV && state.host && state.host !== host) {
		console.warn('Lightbox handle is already bound to another Root.');
	}
	state.host = host;
	for (const reg of state.triggers.values()) host.syncTrigger(reg);
	return () => {
		if (state.host === host) state.host = null;
	};
}

/** @internal The bound Root host (reactive), or `null` while none is mounted. */
export function getLightboxHandleHost(handle: AnyLightboxHandle): LightboxHandleHost | null {
	return getHandleState(handle).host;
}

/**
 * @internal Register a trigger on the handle. Returns cleanup. The
 * registration object is mutated in place by Trigger; call
 * `touchHandleTrigger` after mutating its element/image/morph fields.
 */
export function registerHandleTrigger(
	handle: AnyLightboxHandle,
	reg: LightboxHandleTriggerRegistration
): () => void {
	const state = getHandleState(handle);
	const prev = state.triggers.get(reg.id);
	if (prev && prev !== reg) state.host?.unsyncTrigger(prev);
	state.triggers.set(reg.id, reg);
	state.host?.syncTrigger(reg);
	return () => {
		if (state.triggers.get(reg.id) !== reg) return;
		state.triggers.delete(reg.id);
		state.host?.unsyncTrigger(reg);
	};
}

/** @internal Re-sync a mutated registration object to the bound Root. */
export function touchHandleTrigger(
	handle: AnyLightboxHandle,
	reg: LightboxHandleTriggerRegistration
): void {
	const state = getHandleState(handle);
	if (state.triggers.get(reg.id) !== reg) return;
	state.host?.syncTrigger(reg);
}
