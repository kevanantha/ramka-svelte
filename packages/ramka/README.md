# ramka-svelte

**The lightbox for Svelte.** Unstyled, accessible lightbox primitives for Svelte 5, built on native scrolling and view transitions. Morph, swipe, zoom, and pull-to-dismiss, all out of the box.

A port of [ramka](https://github.com/arturbien/ramka) by Artur Bień. _ramka_ is Polish for "frame".

**[Documentation](https://ramka-svelte.vercel.app)** · [GitHub](https://github.com/kevanantha/ramka-svelte)

## Install

```bash
pnpm add ramka-svelte
```

Requires Svelte 5.40 or later.

## Usage

```svelte
<script lang="ts">
	import * as Lightbox from 'ramka-svelte/lightbox';
	let { items } = $props();
</script>

<Lightbox.Root itemIds={items.map((item) => item.id)}>
	{#each items as item (item.id)}
		<Lightbox.Trigger itemId={item.id}>
			{#snippet children({ image })}
				<img {@attach image} src={item.thumb} alt={item.alt} />
			{/snippet}
		</Lightbox.Trigger>
	{/each}

	<Lightbox.Portal>
		<Lightbox.Backdrop />
		<Lightbox.Content aria-label="Photo viewer">
			<Lightbox.Slides aria-label="Photos">
				{#each items as item, i (item.id)}
					<Lightbox.Slide>
						<Lightbox.Item index={i} itemId={item.id} caption={item.caption}>
							<Lightbox.Zoom>
								<Lightbox.Media width={item.width} height={item.height}>
									<img src={item.src} alt={item.alt} />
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
```

The parts are unstyled: bring your own CSS. The [documentation](https://ramka-svelte.vercel.app/docs) covers every part, styling, view transitions, gestures, zoom, RTL, CSP and server rendering, with presets to copy.

## Coming from ramka for React

The parts, props and behavior are ramka's, in Svelte idioms:

- `open` and `value` are bindable (`bind:open`, `bind:value`). The `onOpenChange`, `onOpenChangeComplete` and `onValueChange` callbacks still exist.
- Render functions are snippets, and `imageRef` / `morphRef` are the attachments `image` / `morph`: `{@attach image}` instead of `ref={imageRef}`.
- There is no `render` prop: style parts with classes and nest content in their snippets. For a Trigger that is a link (`render={<Link href={…} />}`), pass `href`: a plain click opens the lightbox, a Cmd/Ctrl/Shift/Alt or middle click is left to the browser.
- Parts take a bindable `ref` for their element. `bind:this` on `Zoom` gives the `LightboxZoomRef` handle.
- Bugs in the original are fixed rather than copied. For example, without `maxZoom` every slide caps at its image's natural size.

## Upgrading from 0.1

This release follows ramka 0.1.0, which addresses items by id instead of position. Change:

- `Lightbox.Trigger index={i}` to `itemId={item.id}`, and give every `Lightbox.Item` the same `itemId` next to its `index`.
- `value` / `bind:value` is now the active item's `itemId` (a string), and `onValueChange(itemId, { index, source })` replaces `onValueChange(index, { source })`.
- `onValueChange` fires only when the active item changes. Opening the item that is already active no longer calls it: the first item, before anything else has been viewed, or the item the viewer was closed on. `bind:value` is left as it was too. To act on every open, handle the Trigger's `onclick`, which knows its `itemId`.
- Root `count` is now `itemIds`: the gallery's ids in viewer order.
- `handle.open(index, { triggerId })` and `handle.goTo(index)` are now `handle.open(itemId, { payload })` and `handle.goTo(itemId)`. Triggers no longer need an `id` to be found.
- `data-popup-open`, `aria-expanded` and `aria-controls` are on the Trigger that opened the lightbox only. Use `data-active` for the one showing the current item.
- The `--lightbox-morph-radius-*` and `--lightbox-morph-border-radius-from/to` variables are gone. The composited morph still rounds corners; the stock fallback morph is square.

[CHANGELOG.md](./CHANGELOG.md) lists every change.

New: `Lightbox.VirtualSlides` for galleries too large to mount a slide per item, Trigger `payload` with `getLightboxPayload()` so one Root can serve many galleries, and `overflowItemIds` for "+N" tiles.

## License

[MIT](./LICENSE), with Artur Bień's copyright from the original. See [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md).
