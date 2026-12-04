<!-- Port of the original docs' app/(docs)/examples/lightbox/shared-lightbox. -->
<script lang="ts">
	import ExampleShell from '#lib/components/ExampleShell.svelte';
	import ChatFeed from './ChatFeed.svelte';

	const code = 'rounded bg-neutral-100 px-1 py-0.5 text-xs dark:bg-neutral-800';
</script>

<ExampleShell title="Shared lightbox">
	{#snippet description()}
		One lightbox, many galleries: a group chat with a thousand messages and a single
		<code class={code}>Lightbox.Root</code>. Every photo's
		<code class={code}>Lightbox.Trigger</code>
		carries its message as a <code class={code}>payload</code>, and the viewer reads it with
		<code class={code}>getLightboxPayload()</code>, so opening, swiping and closing never re-render
		the feed. The feed is virtualized, so only the rows on screen exist, along with their Triggers.
		If the photo you close on belongs to an unmounted row, the <code class={code}>reveal</code>
		option of
		<code class={code}>scrollTriggerIntoView</code> scrolls it back so the close morph has a tile to
		land on. With <code class={code}>morphTo="closest"</code>, closing on a photo behind “+N” lands
		on the “+N” tile.
	{/snippet}

	<ChatFeed />
</ExampleShell>
