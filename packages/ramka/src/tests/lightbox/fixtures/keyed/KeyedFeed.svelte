<!--
	`keyed-triggers.test.tsx`'s trees: rows of keyed Triggers (`rows`, see
	`FeedRow`) and upstream's `Viewer` (a Root with the view-transition morph
	on, rendering the payload's message).

	- Rows sit before the Root and use `handle` (detached Triggers), or, with
	  `inside`, sit inside the Root and use no handle.
	- `open`: upstream's controlled `open` + `onOpenChange={set}`, as a binding
	  to the test's toggle. `defaultOpen` is the initial uncontrolled value.
	- `viewer`: while `false` the Root is unmounted (upstream's `rerender`
	  without the Viewer).
	- Every other Root prop passes through; upstream's `defaultValue` is an
	  unbound `value`.
-->
<script lang="ts">
	import * as Lightbox from '../../../../lib/lightbox';
	import type { LightboxHandle, LightboxRootProps } from '../../../../lib/lightbox';
	import KeyedViewer from './KeyedViewer.svelte';
	import MessageTiles from './MessageTiles.svelte';
	import type { FeedRow, Message, Payload, Toggle } from './keyed-types';

	let {
		handle,
		rows = [],
		inside = false,
		messages,
		reverse = false,
		keepMounted = false,
		onPayload,
		onRender,
		defaultOpen = false,
		open: openToggle,
		viewer,
		...rootProps
	}: {
		handle?: LightboxHandle<Payload>;
		rows?: FeedRow[];
		inside?: boolean;
		messages: Message[];
		reverse?: boolean;
		keepMounted?: boolean;
		onPayload?: (payload: Payload | undefined) => void;
		onRender?: (src: string) => void;
		defaultOpen?: boolean;
		open?: Toggle;
		viewer?: Toggle;
	} & Omit<LightboxRootProps<Payload>, 'children' | 'handle' | 'open'> = $props();

	// svelte-ignore state_referenced_locally
	let localOpen = $state(defaultOpen);
</script>

{#snippet feed(tileHandle: LightboxHandle<Payload> | undefined)}
	{#each rows as row, r (r)}
		{#if !row.row || row.row.value}
			{#if row.kind === 'overflow'}
				{@const hidden = row.message.images.slice(4)}
				{#each row.message.images.slice(0, 4) as src, i (src)}
					<Lightbox.Trigger
						handle={tileHandle}
						itemId={src}
						overflowItemIds={i === 3 ? hidden : undefined}
						payload={{ messageId: row.messageId }}
						data-testid="t-{src}"
					>
						{#snippet children({ image })}
							<img {@attach image} src="{src}-thumb.jpg" alt="" />
						{/snippet}
					</Lightbox.Trigger>
				{/each}
			{:else if row.kind === 'single'}
				<Lightbox.Trigger
					handle={tileHandle}
					itemId={row.itemId}
					payload={{ messageId: row.messageId }}
					data-testid="t-{row.itemId}"
				>
					{#snippet children({ image })}
						<img {@attach image} src="{row.itemId}-thumb.jpg" alt="" />
					{/snippet}
				</Lightbox.Trigger>
			{:else}
				<MessageTiles
					message={row.message}
					handle={tileHandle}
					visible={row.visible}
					bare={row.bare}
					{onRender}
				/>
			{/if}
		{/if}
	{/each}
{/snippet}

{#if !inside}
	{@render feed(handle)}
{/if}
{#if !viewer || viewer.value}
	<Lightbox.Root
		{handle}
		viewTransition
		awaitImageDecode={false}
		{...rootProps}
		bind:open={
			() => openToggle?.value ?? localOpen,
			(next) => {
				if (openToggle) openToggle.value = next;
				else localOpen = next;
			}
		}
	>
		{#if inside}
			{@render feed(undefined)}
		{/if}
		<KeyedViewer {messages} {reverse} {keepMounted} {onPayload} />
	</Lightbox.Root>
{/if}
