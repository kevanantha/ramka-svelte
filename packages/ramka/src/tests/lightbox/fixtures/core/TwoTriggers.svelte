<!-- Two triggers for itemId "0" (testids trigger-a / trigger-b) and one item. -->
<script lang="ts">
	import * as Lightbox from '../../../../lib/lightbox';
	import type { LightboxHandle } from '../../../../lib/lightbox';
	import SlidesHost from '../SlidesHost.svelte';

	let {
		handle,
		ids = []
	}: {
		handle?: LightboxHandle;
		/** DOM `id`s of the two triggers. */
		ids?: string[];
	} = $props();
</script>

<Lightbox.Root {handle}>
	<Lightbox.Trigger itemId="0" id={ids[0]} data-testid="trigger-a">A</Lightbox.Trigger>
	<Lightbox.Trigger itemId="0" id={ids[1]} data-testid="trigger-b">B</Lightbox.Trigger>
	<Lightbox.Portal>
		<Lightbox.Content data-testid="content" aria-label="Test">
			<SlidesHost>
				{#snippet children(i)}
					<Lightbox.Item index={i} itemId={String(i)} data-testid="item-0">Item 0</Lightbox.Item>
				{/snippet}
			</SlidesHost>
		</Lightbox.Content>
	</Lightbox.Portal>
</Lightbox.Root>
