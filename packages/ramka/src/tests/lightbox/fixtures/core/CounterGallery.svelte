<!-- Four items and a Counter; `custom` renders "{current} of {total}". -->
<script lang="ts">
	import * as Lightbox from '../../../../lib/lightbox';
	import SlidesHost from '../SlidesHost.svelte';

	let {
		value = '0',
		itemIds,
		custom = false
	}: { value?: string; itemIds?: readonly string[]; custom?: boolean } = $props();
</script>

<Lightbox.Root open {value} {itemIds}>
	<Lightbox.Portal>
		<Lightbox.Content aria-label="Test">
			<SlidesHost count={4}>
				{#snippet children(i)}
					<Lightbox.Item index={i} itemId={String(i)}>Item {i}</Lightbox.Item>
				{/snippet}
			</SlidesHost>
			{#if custom}
				<Lightbox.Counter data-testid="counter">
					{#snippet children({ current, total })}
						<span>{`${current} of ${total}`}</span>
					{/snippet}
				</Lightbox.Counter>
			{:else}
				<Lightbox.Counter data-testid="counter" />
			{/if}
		</Lightbox.Content>
	</Lightbox.Portal>
</Lightbox.Root>
