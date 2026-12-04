/**
 * Animated slide removal for the dynamic-items debug page (the original's
 * `use-animated-item-removal.ts`). Marks an item as removing so its slide,
 * thumbnail and page trigger dissolve, then drops it from the list after the
 * exit animation.
 */
import { SvelteSet } from 'svelte/reactivity';

/** Matches `--dynamic-item-remove-duration` in dynamic-items.css. */
export const DYNAMIC_ITEM_REMOVE_MS = 380;

export interface DynamicItem {
	id: string;
	src: string;
	thumb: string;
	alt: string;
	caption: string;
	width: number;
	height: number;
}

/** The page state the engine reads and writes, as live getters/setters. */
export interface AnimatedItemRemovalHost {
	items: DynamicItem[];
	activeId: string;
	readonly autoRecover: boolean;
}

/**
 * Removing an item never shifts the active id — identity survives reindexing.
 * Only removing the ACTIVE item needs a decision: with auto-recover the app
 * steps to the neighbour now at the removed position; without it, `value`
 * keeps pointing at the removed id and the library's fallback shows.
 */

export class AnimatedItemRemoval {
	#host: AnimatedItemRemovalHost;
	#removing = new SvelteSet<string>();
	#timers = new Map<string, number>();

	/** Create during component init: pending removals are dropped on unmount. */
	constructor(host: AnimatedItemRemovalHost) {
		this.#host = host;
		$effect(() => () => this.clearPending());
	}

	isRemoving = (item: DynamicItem) => this.#removing.has(item.id);

	clearPending() {
		for (const timer of this.#timers.values()) window.clearTimeout(timer);
		this.#timers.clear();
		this.#removing.clear();
	}

	removeAt(index: number) {
		const item = this.#host.items[index];
		if (!item) return;
		const key = item.id;
		if (this.#timers.has(key)) return;

		const wasActive = key === this.#host.activeId;
		this.#removing.add(key);

		const timer = window.setTimeout(() => {
			this.#timers.delete(key);
			this.#removing.delete(key);
			const host = this.#host;
			// Find it again: the list may have grown or shrunk meanwhile.
			const removeIndex = host.items.findIndex((entry) => entry.id === key);
			if (removeIndex === -1) return;
			const next = host.items.filter((entry) => entry.id !== key);
			host.items = next;
			if (host.autoRecover && wasActive && next.length > 0) {
				host.activeId = next[Math.min(removeIndex, next.length - 1)]!.id;
			}
		}, DYNAMIC_ITEM_REMOVE_MS);

		this.#timers.set(key, timer);
	}
}
