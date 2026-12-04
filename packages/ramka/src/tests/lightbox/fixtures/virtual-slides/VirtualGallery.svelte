<!--
	ramka's `VirtualGallery`: a 1000-photo Root with `Lightbox.VirtualSlides`.
	React's `defaultOpen` / `defaultValue` are unbound `open` / `value` here, so
	Root owns them after mount.
-->
<script lang="ts">
	import * as Lightbox from '../../../../lib/lightbox';
	import type { LightboxHandle, NavigationSource } from '../../../../lib/lightbox';
	import type { TextDirection } from '../../../../lib/lightbox/lightbox-direction';

	let {
		ids,
		defaultOpen = true,
		defaultValue,
		loop,
		dir,
		handle,
		onValueChange,
		triggers = []
	}: {
		ids: string[] | null;
		defaultOpen?: boolean;
		defaultValue?: string;
		loop?: boolean;
		dir?: TextDirection;
		handle?: LightboxHandle;
		onValueChange?: (value: string, details: { index: number; source: NavigationSource }) => void;
		triggers?: string[];
	} = $props();
</script>

<Lightbox.Root
	itemIds={ids ?? undefined}
	open={defaultOpen}
	value={defaultValue}
	{loop}
	{dir}
	{handle}
	{onValueChange}
	viewTransition={false}
>
	{#each triggers as id (id)}
		<Lightbox.Trigger itemId={id} data-testid="trigger-{id}">{id}</Lightbox.Trigger>
	{/each}
	<Lightbox.Portal>
		<Lightbox.Content data-testid="content" aria-label="Photos">
			<Lightbox.VirtualSlides data-testid="slides" aria-label="Photos">
				{#snippet children(index, itemId)}
					<Lightbox.Slide data-slide-index={index} data-testid="slide-{itemId}">
						<Lightbox.Item {index} {itemId} data-testid="item-{itemId}">{itemId}</Lightbox.Item>
					</Lightbox.Slide>
				{/snippet}
			</Lightbox.VirtualSlides>
			<Lightbox.Previous data-testid="previous">Previous</Lightbox.Previous>
			<Lightbox.Next data-testid="next">Next</Lightbox.Next>
			<Lightbox.Counter data-testid="counter" />
		</Lightbox.Content>
	</Lightbox.Portal>
</Lightbox.Root>
