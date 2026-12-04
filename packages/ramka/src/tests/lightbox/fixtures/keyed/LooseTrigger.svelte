<!--
	A Root holding one Trigger given `triggerProps` as is, bypassing the Trigger's
	prop types (upstream's `Loose` cast), for the missing-`itemId` error.
-->
<script lang="ts">
	import type { Component } from 'svelte';
	import * as Lightbox from '../../../../lib/lightbox';

	let { triggerProps }: { triggerProps: Record<string, unknown> } = $props();

	const Loose = Lightbox.Trigger as unknown as Component<Record<string, unknown>>;
</script>

<Lightbox.Root>
	<Loose {...triggerProps} />
</Lightbox.Root>
