<!--
	`identity-api-ssr.test.tsx`'s `Page`: a Root server-rendered open at "sky",
	one Trigger per id (`t-{id}`), and a Counter in an in-place Portal.
-->
<script lang="ts">
	import * as Lightbox from '../../../../lib/lightbox';

	let { ids, itemIds }: { ids: readonly string[]; itemIds?: readonly string[] } = $props();
</script>

<Lightbox.Root open value="sky" {itemIds}>
	{#each ids as id (id)}
		<Lightbox.Trigger itemId={id} data-testid="t-{id}">{id}</Lightbox.Trigger>
	{/each}
	<Lightbox.Portal container={null}>
		<Lightbox.Content aria-label="viewer">
			<Lightbox.Counter data-testid="counter" />
		</Lightbox.Content>
	</Lightbox.Portal>
</Lightbox.Root>
