<!-- An open gallery whose `value` this parent owns, plus a button that picks "c". -->
<script lang="ts">
	import IdentityGallery from './IdentityGallery.svelte';

	let value = $state('a');
</script>

<button type="button" data-testid="pick-c" onclick={() => (value = 'c')}>Pick c</button>
<IdentityGallery
	ids={['a', 'b', 'c']}
	defaultOpen
	{value}
	onValueChange={(next) => (value = next)}
/>
