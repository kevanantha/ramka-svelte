import { createSubscriber } from 'svelte/reactivity';

interface Entry {
	subscribe: () => void;
	update: (() => void) | null;
}

/**
 * Change notification by key. A reaction that calls `track(key)` reruns only
 * when `notify(key)` names that key, so a change that concerns two of n
 * readers (the old and new active slide) reruns two of them, not n.
 */
export class KeyedNotifier<Key> {
	readonly #entries = new Map<Key, Entry>();

	track(key: Key): void {
		// Outside a reaction there is nothing to rerun, and an entry would never
		// be released.
		if (!$effect.tracking()) return;
		let entry = this.#entries.get(key);
		if (!entry) {
			const created: Entry = { subscribe: () => {}, update: null };
			created.subscribe = createSubscriber((update) => {
				created.update = update;
				return () => {
					created.update = null;
					if (this.#entries.get(key) === created) this.#entries.delete(key);
				};
			});
			this.#entries.set(key, created);
			entry = created;
		}
		entry.subscribe();
	}

	notify(key: Key): void {
		this.#entries.get(key)?.update?.();
	}

	notifyAll(): void {
		for (const entry of this.#entries.values()) entry.update?.();
	}
}
