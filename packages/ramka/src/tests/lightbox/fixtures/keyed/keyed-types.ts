/** `keyed-triggers.test.tsx`'s chat-feed shapes. */
export interface Message {
	id: string;
	images: string[];
}

export interface Payload {
	messageId: string;
}

/** A reactive boolean the test flips (see `keyed-state.svelte.ts`). */
export interface Toggle {
	value: boolean;
}

/**
 * One row of Triggers in `KeyedFeed`. `row`, when given, mounts the row only
 * while it is `true` (upstream's `VirtualRow`).
 * - `tiles`: upstream's `MessageTiles`. `bare` drops the Trigger children.
 * - `overflow`: upstream's inline `Tiles`: the first four images, the fourth
 *   standing in for the rest through `overflowItemIds`.
 * - `single`: one Trigger for `itemId` (an image quoted on its own).
 */
export type FeedRow = { row?: Toggle } & (
	| { kind?: 'tiles'; message: Message; visible?: number; bare?: boolean }
	| { kind: 'overflow'; message: Message; messageId: string }
	| { kind: 'single'; itemId: string; messageId: string }
);
