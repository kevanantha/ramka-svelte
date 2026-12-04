<!--
	ramka's `SlidesLightbox` harness from lightbox-slides.test.tsx: an open
	Root with `itemCount` triggers, slides and thumbnails. `defaultValue` (an
	index, as upstream's harness takes it) is passed unbound as that item's id, so
	Root owns the value after mount.
-->
<script lang="ts">
	import * as Lightbox from '../../../../lib/lightbox';
	import type { NavigationSource, TextDirection } from '../../../../lib/lightbox';

	let {
		itemCount = 8,
		defaultValue = 0,
		loop = false,
		dir = 'ltr',
		onValueChange
	}: {
		itemCount?: number;
		defaultValue?: number;
		loop?: boolean;
		dir?: TextDirection;
		onValueChange?: (value: string, details: { index: number; source: NavigationSource }) => void;
	} = $props();
</script>

<Lightbox.Root open value={String(defaultValue)} {loop} {dir} {onValueChange}>
	{#each { length: itemCount }, i (i)}
		<Lightbox.Trigger itemId={String(i)} data-testid="trigger-{i}">Trigger {i}</Lightbox.Trigger>
	{/each}

	<Lightbox.Portal>
		<Lightbox.Content data-testid="content" aria-label="Slides lightbox">
			<Lightbox.Slides data-testid="slides" preload={itemCount}>
				{#each { length: itemCount }, i (i)}
					<Lightbox.Slide data-testid="slide-{i}">
						<Lightbox.Item index={i} itemId={String(i)} data-testid="item-{i}"
							>Item {i}</Lightbox.Item
						>
					</Lightbox.Slide>
				{/each}
			</Lightbox.Slides>

			<Lightbox.ThumbnailGroup data-testid="thumb-group">
				{#each { length: itemCount }, i (i)}
					<Lightbox.Thumbnail index={i} data-testid="thumb-{i}">Thumb {i}</Lightbox.Thumbnail>
				{/each}
			</Lightbox.ThumbnailGroup>
		</Lightbox.Content>
	</Lightbox.Portal>
</Lightbox.Root>
