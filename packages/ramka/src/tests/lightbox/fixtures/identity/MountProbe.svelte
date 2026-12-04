<!-- Slide content that reports its mount (React's `useLayoutEffect` probe). -->
<script lang="ts">
	let { id, onMount }: { id: string; onMount: (id: string) => void } = $props();

	$effect(() => {
		onMount(id);
	});
</script>
