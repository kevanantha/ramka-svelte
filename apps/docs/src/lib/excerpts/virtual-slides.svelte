<!-- @docs-excerpt-title Slides → VirtualSlides -->
<script lang="ts">
	import * as Lightbox from 'ramka-svelte/lightbox';
	let { photos }: { photos: { id: string; src: string; alt: string }[] } = $props(); // @docs-hide
</script>

<!-- 1. Every itemId, in viewer order. -->
<Lightbox.Root itemIds={photos.map((photo) => photo.id)}>
	<Lightbox.Portal>
		<Lightbox.Backdrop />
		<Lightbox.Content>
			<!-- 2. Children become a snippet. It only runs for mounted slides. -->
			<Lightbox.VirtualSlides>
				{#snippet children(index, itemId)}
					<!-- 3. Every slide as wide as the scroller. -->
					<Lightbox.Slide style="flex: 0 0 100%">
						<Lightbox.Item {index} {itemId}>
							<Lightbox.Media>
								<img src={photos[index]!.src} alt={photos[index]!.alt} />
							</Lightbox.Media>
						</Lightbox.Item>
					</Lightbox.Slide>
				{/snippet}
			</Lightbox.VirtualSlides>
		</Lightbox.Content>
	</Lightbox.Portal>
</Lightbox.Root>
