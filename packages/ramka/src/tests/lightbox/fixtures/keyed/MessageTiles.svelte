<!--
	`keyed-triggers.test.tsx`'s `MessageTiles`: a message's first `visible`
	images as keyed Triggers on one handle; the last visible tile shows "+N"
	and crossfades when images are hidden. Without `handle` the Triggers join
	the enclosing Root; `bare` drops the children (upstream's childless
	`<LightboxTrigger … />`).

	React counts how often each Trigger's render function runs. A Svelte
	snippet body runs once; what re-runs is each expression reading the
	Trigger's render state. `onRender` sits in one such expression, reading
	`open` and `active`, so it counts the times this tile's render state
	changed under it.
-->
<script lang="ts">
	import * as Lightbox from '../../../../lib/lightbox';
	import type { LightboxHandle } from '../../../../lib/lightbox';
	import type { Message, Payload } from './keyed-types';

	let {
		message,
		handle,
		visible = 4,
		bare = false,
		onRender
	}: {
		message: Message;
		handle?: LightboxHandle<Payload>;
		visible?: number;
		bare?: boolean;
		onRender?: (src: string) => void;
	} = $props();

	const extra = $derived(message.images.length - visible);

	function rendered(src: string, open: boolean, active: boolean): undefined {
		void open;
		void active;
		onRender?.(src);
		return undefined;
	}
</script>

<div>
	{#each message.images.slice(0, visible) as src, i (src)}
		{#if bare}
			<Lightbox.Trigger
				{handle}
				itemId={src}
				payload={{ messageId: message.id }}
				data-testid="t-{src}"
			/>
		{:else}
			<Lightbox.Trigger
				{handle}
				itemId={src}
				payload={{ messageId: message.id }}
				crossfade={i === visible - 1 && extra > 0 ? 'both' : undefined}
				data-testid="t-{src}"
			>
				{#snippet children(state)}
					<img
						{@attach state.image}
						src="{src}-thumb.jpg"
						alt=""
						data-render={rendered(src, state.open, state.active)}
					/>
					{#if i === visible - 1 && extra > 0}<span>+{extra}</span>{/if}
				{/snippet}
			</Lightbox.Trigger>
		{/if}
	{/each}
</div>
