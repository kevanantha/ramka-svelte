import { flushSync } from 'svelte';
import type { Attachment } from 'svelte/attachments';

/**
 * A minimal vertical list virtualizer with measured row heights: the part of
 * `@tanstack/react-virtual`'s `useVirtualizer` the chat feed uses (estimate,
 * measure, overscan, `scrollToIndex`). Rows render absolutely positioned at
 * `start`; `measure` records their real height once they mount.
 */
export interface VirtualRow {
	index: number;
	start: number;
}

type Align = 'start' | 'center' | 'end';

export class Virtualizer {
	readonly #count: number;
	readonly #overscan: number;
	#element: HTMLElement | null = null;
	/** A `scrollToIndex` target, re-applied while rows around it get measured. */
	#target: { index: number; align: Align } | null = null;
	/** Where the target last put the scroll position. */
	#appliedTop = -1;

	#sizes = $state.raw<number[]>([]);
	#scrollTop = $state(0);
	#viewport = $state(0);

	/** Row tops, plus the total height at the end. */
	#offsets = $derived.by(() => {
		const offsets = new Array<number>(this.#sizes.length + 1);
		offsets[0] = 0;
		for (let i = 0; i < this.#sizes.length; i += 1) offsets[i + 1] = offsets[i]! + this.#sizes[i]!;
		return offsets;
	});

	readonly totalSize = $derived(this.#offsets[this.#sizes.length] ?? 0);

	/** The rows to mount: the visible ones plus `overscan` on each side. */
	readonly rows = $derived.by((): VirtualRow[] => {
		// Nothing until the scroll element is measured (also on the server).
		if (this.#viewport === 0) return [];
		const offsets = this.#offsets;
		let low = 0;
		let high = this.#count - 1;
		while (low < high) {
			const mid = (low + high + 1) >> 1;
			if (offsets[mid]! <= this.#scrollTop) low = mid;
			else high = mid - 1;
		}
		let last = low;
		const bottom = this.#scrollTop + this.#viewport;
		while (last < this.#count - 1 && offsets[last + 1]! < bottom) last += 1;
		const first = Math.max(0, low - this.#overscan);
		last = Math.min(this.#count - 1, last + this.#overscan);
		const rows: VirtualRow[] = [];
		for (let index = first; index <= last; index += 1) rows.push({ index, start: offsets[index]! });
		return rows;
	});

	#rowObserver: ResizeObserver | null = null;

	constructor(options: {
		count: number;
		estimateSize: (index: number) => number;
		overscan: number;
	}) {
		this.#count = options.count;
		this.#overscan = options.overscan;
		this.#sizes = Array.from({ length: options.count }, (_, i) => options.estimateSize(i));
	}

	/** Attach to the scroll element. */
	scrollElement: Attachment<HTMLElement> = (element) => {
		this.#element = element;
		const onScroll = () => {
			// Any scroll but our own (the user, scrollIntoView) drops a
			// pending `scrollToIndex` target.
			if (element.scrollTop !== this.#appliedTop) this.#target = null;
			this.#scrollTop = element.scrollTop;
		};
		const viewportObserver = new ResizeObserver(() => (this.#viewport = element.clientHeight));
		this.#rowObserver = new ResizeObserver((entries) => this.#onRowsResized(entries));
		this.#viewport = element.clientHeight;
		element.addEventListener('scroll', onScroll, { passive: true });
		viewportObserver.observe(element);
		return () => {
			element.removeEventListener('scroll', onScroll);
			viewportObserver.disconnect();
			this.#rowObserver?.disconnect();
			this.#rowObserver = null;
			this.#element = null;
		};
	};

	/** Attach to each row (with a `data-index`) so its real height is used. */
	measure: Attachment<HTMLElement> = (row) => {
		this.#rowObserver?.observe(row);
		return () => this.#rowObserver?.unobserve(row);
	};

	scrollToIndex(index: number, options: { align: Align }) {
		this.#target = { index, align: options.align };
		this.#applyTarget();
	}

	#applyTarget() {
		const element = this.#element;
		if (!element || !this.#target) return;
		const { index, align } = this.#target;
		const start = this.#offsets[index] ?? 0;
		const size = this.#sizes[index] ?? 0;
		const viewport = element.clientHeight;
		// Like TanStack: the max is the element's own, which counts content
		// after the rows (the sticky pill), and the last row aligns to it.
		const max = Math.max(0, element.scrollHeight - viewport);
		const top =
			align === 'end' && index === this.#count - 1
				? max
				: align === 'start'
					? start
					: align === 'end'
						? start + size - viewport
						: start + size / 2 - viewport / 2;
		element.scrollTop = Math.min(max, Math.max(0, top));
		this.#appliedTop = element.scrollTop;
		this.#scrollTop = element.scrollTop;
	}

	#onRowsResized(entries: ResizeObserverEntry[]) {
		const element = this.#element;
		if (!element) return;
		const sizes = [...this.#sizes];
		let changed = false;
		// Rows above the viewport that changed height would shift what's on
		// screen; keep it still by moving the scroll position with them.
		let shift = 0;
		for (const entry of entries) {
			const index = Number((entry.target as HTMLElement).dataset.index);
			const height = entry.borderBoxSize[0]?.blockSize ?? entry.contentRect.height;
			if (!Number.isInteger(index) || sizes[index] === height) continue;
			if (this.#offsets[index]! < element.scrollTop) shift += height - sizes[index]!;
			sizes[index] = height;
			changed = true;
		}
		if (!changed) return;
		this.#sizes = sizes;
		// Commit the new total height before scrolling, or the scroll clamps.
		flushSync();
		if (this.#target) {
			this.#applyTarget();
		} else if (shift !== 0) {
			element.scrollTop += shift;
			this.#scrollTop = element.scrollTop;
		}
	}
}
