<!--
	"a Root wrapping the feed"'s `PayloadViewer`: the payload is the message,
	and the viewer renders its images. `onRender` runs whenever what the
	viewer renders from (the payload) changes, starting with the first render.
-->
<script lang="ts">
	import * as Lightbox from '../../../../lib/lightbox';
	import { getLightboxPayload } from '../../../../lib';
	import SlidesHost from '../SlidesHost.svelte';
	import type { Message } from './keyed-types';

	let { onRender }: { onRender: () => void } = $props();

	const message = getLightboxPayload<Message>();
	const images = $derived(message.current?.images ?? []);
	$effect.pre(() => {
		void images;
		onRender();
	});
</script>

<Lightbox.Portal>
	<Lightbox.Content aria-label="Viewer">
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
