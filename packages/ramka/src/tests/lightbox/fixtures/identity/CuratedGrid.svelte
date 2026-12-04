<!--
	A curated "Show all photos" grid: five photos chosen out of order, and the
	+N tile stands in for the photos the grid doesn't show.
-->
<script lang="ts">
	import * as Lightbox from '../../../../lib/lightbox';
	import SlidesHost from '../SlidesHost.svelte';

	const all = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6'];
</script>

<Lightbox.Root viewTransition={false} awaitImageDecode={false}>
	<Lightbox.Trigger itemId="p4" data-testid="t-p4" />
	<Lightbox.Trigger itemId="p0" data-testid="t-p0" />
	<Lightbox.Trigger itemId="p6" overflowItemIds={['p1', 'p2', 'p3', 'p5']} data-testid="t-more">
		+4
	</Lightbox.Trigger>
	<Lightbox.Portal>
		<Lightbox.Content aria-label="Viewer">
			<SlidesHost count={all.length}>
				{#snippet children(i)}
					<Lightbox.Item index={i} itemId={all[i]} data-testid="item-{all[i]}" />
				{/snippet}
			</SlidesHost>
			<Lightbox.Next data-testid="next">Next</Lightbox.Next>
		</Lightbox.Content>
	</Lightbox.Portal>
</Lightbox.Root>
