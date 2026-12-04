<!--
	`identity-api.test.tsx`'s `Gallery`: one Trigger (`t-{id}`) and one Item
	(`item-{id}`) per id, a Counter and a Next. `defaultOpen` / `defaultValue`
	and the controlled `value` map to Root's bindables the way
	`TestLightbox.svelte` maps them.

	React's `SlidesHost` keys each Slide by position and its Item by `itemId`,
	so an Item whose position gets another id is remounted; `{#key}` does that
	here.
-->
<script lang="ts">
	import * as Lightbox from '../../../../lib/lightbox';
	import type { LightboxHandle, NavigationSource } from '../../../../lib/lightbox';
	import SlidesHost from '../SlidesHost.svelte';

	let {
		ids,
		defaultOpen = false,
		defaultValue,
		value,
		onValueChange,
		handle
	}: {
		ids: readonly string[];
		defaultOpen?: boolean;
		defaultValue?: string;
		value?: string;
		onValueChange?: (value: string, details: { index: number; source: NavigationSource }) => void;
		handle?: LightboxHandle;
	} = $props();

	// Initial values only, like React's `default*` props.
	// svelte-ignore state_referenced_locally
	let localOpen = $state(defaultOpen);
	// svelte-ignore state_referenced_locally
	let localValue = $state(defaultValue);
</script>

<Lightbox.Root
	viewTransition={false}
	awaitImageDecode={false}
	bind:open={localOpen}
	bind:value={() => value ?? localValue, (next) => (localValue = next)}
	{onValueChange}
	{handle}
>
	{#each ids as id (id)}
		<Lightbox.Trigger itemId={id} data-testid="t-{id}">{id}</Lightbox.Trigger>
	{/each}
	<Lightbox.Portal>
		<Lightbox.Content aria-label="Viewer">
			<SlidesHost count={ids.length}>
				{#snippet children(i)}
					{#key ids[i]}
						<Lightbox.Item index={i} itemId={ids[i]} data-testid="item-{ids[i]}" />
					{/key}
				{/snippet}
			</SlidesHost>
			<Lightbox.Counter data-testid="counter" />
			<Lightbox.Next data-testid="next">Next</Lightbox.Next>
		</Lightbox.Content>
	</Lightbox.Portal>
</Lightbox.Root>
