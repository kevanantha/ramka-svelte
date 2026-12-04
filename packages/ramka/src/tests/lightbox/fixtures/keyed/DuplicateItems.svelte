<!-- An open gallery whose two Items share one itemId. -->
<script lang="ts">
	import * as Lightbox from '../../../../lib/lightbox';
	import SlidesHost from '../SlidesHost.svelte';
</script>

<Lightbox.Root open viewTransition={false} awaitImageDecode={false}>
	<Lightbox.Portal>
		<Lightbox.Content aria-label="Viewer">
			<SlidesHost count={2} slideCount={2}>
				{#snippet children(i)}
					<Lightbox.Item index={i} itemId="same" />
				{/snippet}
			</SlidesHost>
		</Lightbox.Content>
	</Lightbox.Portal>
</Lightbox.Root>
