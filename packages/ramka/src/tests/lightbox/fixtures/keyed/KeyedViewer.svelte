<!--
	`keyed-triggers.test.tsx`'s `ViewerBody` (and the `InlineViewer` /
	`HookViewer` copies): renders the items of the message the payload names.
	React calls `onPayload` on every render; here it runs whenever the payload
	read changes, starting with the first render.

	React keys each Item by `src` inside a Slide keyed by position, so a
	position that gets another image remounts its Item; `{#key}` does that here.
-->
<script lang="ts">
	import * as Lightbox from '../../../../lib/lightbox';
	import { getLightboxPayload } from '../../../../lib';
	import SlidesHost from '../SlidesHost.svelte';
	import type { Message, Payload } from './keyed-types';

	let {
		messages,
		reverse = false,
		keepMounted = false,
		onPayload
	}: {
		messages: Message[];
		reverse?: boolean;
		keepMounted?: boolean;
		onPayload?: (payload: Payload | undefined) => void;
	} = $props();

	const payload = getLightboxPayload<Payload>();
	$effect.pre(() => {
		onPayload?.(payload.current);
	});
	const message = $derived(messages.find((m) => m.id === payload.current?.messageId));
	const images = $derived(
		message ? (reverse ? [...message.images].reverse() : message.images) : []
	);
</script>

<Lightbox.Portal {keepMounted}>
	<Lightbox.Content aria-label="Viewer" data-testid="content">
		<SlidesHost count={images.length} slideCount={images.length}>
			{#snippet children(i)}
				{#key images[i]}
					<Lightbox.Item index={i} itemId={images[i]} data-testid="item-{images[i]}">
						{#snippet children({ image })}
							<img {@attach image} src="{images[i]}-full.jpg" alt="" />
						{/snippet}
					</Lightbox.Item>
				{/key}
			{/snippet}
		</SlidesHost>
	</Lightbox.Content>
</Lightbox.Portal>
