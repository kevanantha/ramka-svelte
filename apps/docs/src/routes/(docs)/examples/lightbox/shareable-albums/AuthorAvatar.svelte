<!--
  The original's shadcn Avatar + AvatarFallback (default size), with its
  classes merged the way tailwind-merge resolves them.
-->
<script lang="ts">
	import type { Album } from './albums';

	let { album }: { album: Album } = $props();
</script>

<span
	data-slot="avatar"
	data-size="default"
	aria-hidden="true"
	class="group/avatar relative flex size-8 shrink-0 rounded-full select-none after:absolute after:inset-0 after:rounded-full after:border after:border-border after:mix-blend-darken dark:after:mix-blend-lighten"
>
	<span
		data-slot="avatar-fallback"
		class="flex size-full items-center justify-center rounded-full text-xs font-semibold {album
			.author.colorClass}"
	>
		{album.author.initials}
	</span>
</span>
