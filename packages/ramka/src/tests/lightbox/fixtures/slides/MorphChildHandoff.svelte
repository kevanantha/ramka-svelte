<!--
	A server-rendered open Root on item 2 whose Trigger morphs from a `morph`
	node inside it, not from its own root.
-->
<script lang="ts">
	import * as Lightbox from '../../../../lib/lightbox';
</script>

<Lightbox.Root open value="2" itemIds={['0', '1', '2']}>
	{#each { length: 3 }, i (i)}
		<Lightbox.Trigger itemId={String(i)} data-testid="trigger-{i}">
			{#snippet children({ morph })}
				<span {@attach morph} data-testid="morph-{i}">open {i}</span>
			{/snippet}
		</Lightbox.Trigger>
	{/each}
	<Lightbox.Portal container={null}>
		<Lightbox.Content aria-label="morph child handoff">
			{#each { length: 3 }, i (i)}
				<Lightbox.Item index={i} itemId={String(i)} aria-label="{i + 1} of 3"
					>Item {i}</Lightbox.Item
				>
			{/each}
		</Lightbox.Content>
	</Lightbox.Portal>
</Lightbox.Root>
