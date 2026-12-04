<!--
	"a Root wrapping the feed": one Root around 20 message rows whose Triggers
	carry the message itself as payload, and a viewer that renders the
	payload's images.

	React counts component renders. Svelte re-runs expressions, not
	components, so each counter sits in the expression that would re-run if
	that part had to update:
	- `onRowRender`: an attribute reading the row's `message`.
	- `onTileRender`: an attribute reading the Trigger's `open` / `active`.
	- `onViewerRender`: `PayloadViewer`'s effect over the payload's images.
-->
<script lang="ts">
	import * as Lightbox from '../../../../lib/lightbox';
	import type { LightboxHandle } from '../../../../lib/lightbox';
	import PayloadViewer from './PayloadViewer.svelte';
	import type { Message, Payload } from './keyed-types';

	let {
		handle,
		messages,
		onRowRender,
		onTileRender,
		onViewerRender
	}: {
		handle: LightboxHandle<Payload>;
		messages: Message[];
		onRowRender: (id: string) => void;
		onTileRender: (src: string) => void;
		onViewerRender: () => void;
	} = $props();

	function row(message: Message): undefined {
		onRowRender(message.id);
		return undefined;
	}

	function tile(src: string, open: boolean, active: boolean): undefined {
		void open;
		void active;
		onTileRender(src);
		return undefined;
	}
</script>

<Lightbox.Root {handle} viewTransition={false} awaitImageDecode={false}>
	{#each messages as message (message.id)}
		<div data-row={row(message)}>
			{#each message.images as src (src)}
				<Lightbox.Trigger itemId={src} payload={message} data-testid="t-{src}">
					{#snippet children(state)}
						<img
							{@attach state.image}
							src="{src}-thumb.jpg"
							alt=""
							data-render={tile(src, state.open, state.active)}
						/>
					{/snippet}
				</Lightbox.Trigger>
			{/each}
		</div>
	{/each}
	<PayloadViewer onRender={onViewerRender} />
</Lightbox.Root>
