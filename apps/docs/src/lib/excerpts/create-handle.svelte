<!-- @docs-excerpt-title createHandle -->
<script lang="ts">
	import * as Lightbox from 'ramka-svelte/lightbox';

	// ids: 'photo-1', 'photo-2', …
	let { images }: { images: { id: string; src: string; alt: string }[] } = $props(); // @docs-hide

	const lightbox = Lightbox.createHandle();
</script>

<button type="button" onclick={() => lightbox.open('photo-1')}> View gallery </button>
{#each images as img (img.id)}
	<Lightbox.Trigger handle={lightbox} itemId={img.id}>
		<img src={img.src} alt={img.alt} />
	</Lightbox.Trigger>
{/each}

<Lightbox.Root handle={lightbox}>
	<Lightbox.Portal>
		<Lightbox.Backdrop />
		<Lightbox.Content>
			<Lightbox.Slides>
				{#each images as img, i (img.id)}
					<Lightbox.Slide>
						<Lightbox.Item index={i} itemId={img.id}>
							<Lightbox.Zoom>
								<Lightbox.Media>
									<img src={img.src} alt={img.alt} />
								</Lightbox.Media>
							</Lightbox.Zoom>
						</Lightbox.Item>
					</Lightbox.Slide>
				{/each}
			</Lightbox.Slides>
			<Lightbox.Close aria-label="Close" />
		</Lightbox.Content>
	</Lightbox.Portal>
</Lightbox.Root>
