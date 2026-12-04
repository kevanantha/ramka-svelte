<!-- Server-rendered open viewer (12 items) with Counter and Next, and Root `itemIds`. -->
<script lang="ts">
	import * as Lightbox from '../../../../lib/lightbox';
	import SlidesHost from '../SlidesHost.svelte';

	let { itemIds }: { itemIds?: readonly string[] } = $props();
</script>

<Lightbox.Root open value="5" {itemIds}>
	<Lightbox.Portal container={null}>
		<Lightbox.Content aria-label="Test">
			<SlidesHost count={12}>
				{#snippet children(i)}
					<Lightbox.Item index={i} itemId={String(i)}>Item {i}</Lightbox.Item>
				{/snippet}
			</SlidesHost>
			<Lightbox.Counter data-testid="ssr-counter" />
			<Lightbox.Next data-testid="ssr-next">Next</Lightbox.Next>
		</Lightbox.Content>
	</Lightbox.Portal>
</Lightbox.Root>
