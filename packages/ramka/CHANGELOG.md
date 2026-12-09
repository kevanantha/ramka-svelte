# Changelog

## 0.2.1

### Fixed

- Opening `Lightbox.Slides` takes time linear in the gallery size again. Each `Lightbox.Item` registering its `itemId` re-checked every Trigger and Item on the page, so opening 1,500 items took about 15 s on a throttled phone. It now takes under 2 s.
- `Lightbox.VirtualSlides` steps that move the mounted window no longer re-render every Trigger, which made them slower than `Lightbox.Slides` on a page with many Triggers.

## 0.2.0

Follows [ramka](https://github.com/arturbien/ramka) 0.1.0 (`de54cac`). Bugs in the original are fixed rather than copied.

### Breaking changes

Items are addressed by id instead of position:

- `Lightbox.Trigger` takes `itemId` instead of `index`, and every `Lightbox.Item` takes the same `itemId` next to its `index`.
- `value` / `bind:value` is the active item's `itemId` (a string). `onValueChange(itemId, { index, source })` replaces `onValueChange(index, { source })`, and it fires only when the active item changes, not when the same item moves to a new index. Opening the item that is already active (the first item before anything else was viewed, or the one the viewer closed on) doesn't call it.
- Root `count` is now `itemIds`: the gallery's ids in viewer order.
- `handle.open(index, { triggerId })` and `handle.goTo(index)` are now `handle.open(itemId, { payload })` and `handle.goTo(itemId)`. A Trigger no longer needs an `id` to be found.
- `data-popup-open`, `aria-expanded` and `aria-controls` are on the Trigger that opened the lightbox only. Use `data-active` for the one showing the current item.
- The `--lightbox-morph-radius-trigger`, `--lightbox-morph-radius-item`, `--lightbox-morph-border-radius-from` and `--lightbox-morph-border-radius-to` variables are gone, and nothing per-morph is written on `<html>`. The composited morph still rounds corners; the stock fallback morph is square.
- `LightboxTriggerProps<Payload>` requires a matching `payload` when the Trigger's handle declares a payload type (`createHandle<Payload>()`).

See "Upgrading from 0.1" in the README for the migration.

### Added

- `Lightbox.VirtualSlides` for galleries too large to mount a slide per item. Requires `itemIds` on Root.
- Trigger `payload`, Root `defaultPayload` and `getLightboxPayload()`, so one Root can serve many galleries.
- Trigger `overflowItemIds` for "Show all" and "+N" tiles that stand in for photos they don't show.
- Trigger `href`: renders an `<a>`. A plain click opens the lightbox; Cmd/Ctrl/Shift/Alt and middle clicks are left to the browser.
- `scrollTriggerIntoView` takes a `reveal(details)` callback, so a virtualized grid can mount the row a close morph lands on.

### Fixed

- The active slide stays put while the window is resized.
- The thumbnail strip scrolls the slides, Tab order through the chrome is fixed, and focus stays trapped in the dialog.
- Safari: the thumbnail strip no longer shifts on zoom-out.
- A sideways trackpad pull no longer scrolls the slides in Safari and Firefox, and a pull's spring-back no longer freezes the lightbox.
- Swipes during the open view transition no longer navigate back or jump the slides, and a trackpad flick that closes the lightbox no longer scrolls the page in Safari.
- WebKit: each morph gets its own keyframe names, so a quick reopen or close skips a full-page restyle.
- Port-only: a Trigger stays hidden under the open viewer when its other attributes change, the first open by `itemId` paints the trigger placeholder, and `onValueChange` reports the first open of another gallery's item at the same index.
- A typed `LightboxHandle<Payload>` is assignable to `LightboxHandle`.
