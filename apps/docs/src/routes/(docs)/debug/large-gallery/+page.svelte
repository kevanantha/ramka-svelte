<!--
  Debug: issue #4's setup. A 1,500-photo grid with one Trigger per photo, and
  a viewer that mounts a Slide and Item per photo (`Lightbox.Slides`) or a
  window of them (`Lightbox.VirtualSlides`). Time a Trigger click until
  Content has `data-open`, and arrow steps until the slides hold still,
  with the CPU throttled to see what a phone sees.

  `?count=` sets the gallery size, `?virtual` switches to VirtualSlides,
  `?no-ids` leaves `itemIds` off Root, `?no-vt` opens without the morph,
  `?no-scroll` drops the `onChange` scroll and `?eager` loads every thumbnail.
-->
<script lang="ts">
	import * as Lightbox from 'ramka-svelte/lightbox';
	import { page } from '$app/state';
	import { ramkaPhotos } from '#lib/example-photos.js';

	const count = $derived(Number(page.url.searchParams.get('count') ?? 1500));
	const virtual = $derived(page.url.searchParams.has('virtual'));
	// Plain Slides also work without `itemIds` (the registry is then the only map).
	const listIds = $derived(virtual || !page.url.searchParams.has('no-ids'));
	const viewTransition = $derived(!page.url.searchParams.has('no-vt'));
	const scrollOnChange = $derived(!page.url.searchParams.has('no-scroll'));
	const lazyThumbs = $derived(!page.url.searchParams.has('eager'));

	const photos = $derived(
		Array.from({ length: count }, (_, i) => {
			const photo = ramkaPhotos[i % ramkaPhotos.length]!;
			return { ...photo, id: `photo-${i}`, alt: `Photo ${i + 1}` };
		})
	);
	const itemIds = $derived(photos.map((photo) => photo.id));

	let value = $state<string | undefined>(undefined);
</script>

{#snippet slide(index: number, itemId: string)}
	{@const photo = photos[index]!}
	<Lightbox.Slide class="h-full w-full flex-[0_0_100%] snap-center">
		<Lightbox.Item {index} {itemId} aria-label="{index + 1} of {count}">
			<Lightbox.Media width={photo.width} height={photo.height}>
				<img src={photo.src} alt={photo.alt} class="h-full w-full object-contain" />
			</Lightbox.Media>
		</Lightbox.Item>
	</Lightbox.Slide>
{/snippet}

<svelte:head>
	<title>Large gallery · debug</title>
</svelte:head>

<div class="p-4">
	<p class="mb-4 text-sm">
		{count} photos · {virtual ? 'VirtualSlides' : 'Slides'}{listIds
			? ''
			: ', no itemIds'}{viewTransition ? '' : ', no view transition'} · active {value ?? '—'}
	</p>

	<Lightbox.Root
		itemIds={listIds ? itemIds : undefined}
		{viewTransition}
		bind:value
		awaitImageDecode={false}
		scrollTriggerIntoView={[
			...(scrollOnChange ? [{ type: 'onChange' as const, behavior: 'instant' as const }] : []),
			{ type: 'onOpenComplete', behavior: 'instant' }
		]}
	>
		<div class="grid grid-cols-3 gap-0.5 sm:grid-cols-6">
			{#each photos as photo (photo.id)}
				<Lightbox.Trigger
					itemId={photo.id}
					class="aspect-square overflow-hidden"
					aria-label={photo.alt}
					data-testid="trigger-{photo.id}"
				>
					{#snippet children({ image })}
						<img
							{@attach image}
							src={photo.thumb}
							alt=""
							loading={lazyThumbs ? 'lazy' : 'eager'}
							class="h-full w-full object-cover"
						/>
					{/snippet}
				</Lightbox.Trigger>
			{/each}
		</div>

		<Lightbox.Portal>
			<Lightbox.Backdrop class="fixed inset-0 bg-black" />
			<Lightbox.Content class="fixed inset-0" aria-label="Photos" data-testid="content">
				{#if virtual}
					<Lightbox.VirtualSlides class="h-full" aria-label="Photos" data-testid="slides">
						{#snippet children(index, itemId)}
							{@render slide(index, itemId)}
						{/snippet}
					</Lightbox.VirtualSlides>
				{:else}
					<Lightbox.Slides class="h-full" preload={2} aria-label="Photos" data-testid="slides">
						{#each photos as photo, index (photo.id)}
							{@render slide(index, photo.id)}
						{/each}
					</Lightbox.Slides>
				{/if}
				<Lightbox.Counter class="fixed top-4 left-4 text-white" />
				<Lightbox.Close class="fixed top-4 right-4 text-white">Close</Lightbox.Close>
			</Lightbox.Content>
		</Lightbox.Portal>
	</Lightbox.Root>
</div>
