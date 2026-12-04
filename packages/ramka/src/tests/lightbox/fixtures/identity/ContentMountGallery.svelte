<!-- A closed gallery whose slide content reports every mount to `onContentMount`. -->
<script lang="ts">
	import * as Lightbox from '../../../../lib/lightbox';
	import SlidesHost from '../SlidesHost.svelte';
	import MountProbe from './MountProbe.svelte';

	let { ids, onContentMount }: { ids: readonly string[]; onContentMount: (id: string) => void } =
		$props();
</script>

<Lightbox.Root viewTransition={false} awaitImageDecode={false}>
	{#each ids as id (id)}
		<Lightbox.Trigger itemId={id} data-testid="t-{id}" />
	{/each}
	<Lightbox.Portal>
		<Lightbox.Content aria-label="Viewer">
			<SlidesHost count={ids.length}>
				{#snippet children(i)}
					<Lightbox.Item index={i} itemId={ids[i]} data-testid="item-{ids[i]}">
						<MountProbe id={ids[i]} onMount={onContentMount} />
					</Lightbox.Item>
				{/snippet}
			</SlidesHost>
		</Lightbox.Content>
	</Lightbox.Portal>
</Lightbox.Root>
