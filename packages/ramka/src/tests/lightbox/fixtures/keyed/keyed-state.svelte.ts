import { flushSync, untrack } from 'svelte';

import {
	getLightboxHandleHost,
	type AnyLightboxHandle
} from '../../../../lib/lightbox/lightbox-handle.svelte';
import type { Toggle } from './keyed-types';

/** A reactive boolean, for state upstream's fixtures keep in `useState`. */
export function createToggle(initial: boolean): Toggle {
	let value = $state(initial);
	return {
		get value() {
			return value;
		},
		set value(next) {
			value = next;
		}
	};
}

/**
 * The port's stand-in for upstream's `subscribeLightboxHandle`. Upstream's
 * Triggers subscribe to a handle's listener set, which registration churn
 * notifies; here a Trigger's render state is a `$derived` over the handle's
 * host, so a "notification" is that derived re-running. This effect reads
 * what a Trigger outside the open gallery reads (`isOpen`, then, while open,
 * its item's index) and calls `onStoreChange` each time it re-runs.
 */
export function subscribeLightboxHandle(
	handle: AnyLightboxHandle,
	onStoreChange: () => void
): () => void {
	let first = true;
	const unsubscribe = $effect.root(() => {
		$effect.pre(() => {
			const host = getLightboxHandleHost(handle);
			if (host?.isOpen) host.getItemIndex('');
			if (first) {
				first = false;
				return;
			}
			untrack(onStoreChange);
		});
	});
	flushSync();
	return unsubscribe;
}
