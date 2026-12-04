<!--
  The original's shadcn Avatar + AvatarFallback (initials on the participant's
  color), with its classes merged the way tailwind-merge resolves them.
-->
<script lang="ts">
	import type { ChatParticipant } from './chat-data';

	let { person, size = 'sm' }: { person: ChatParticipant; size?: 'sm' | 'default' } = $props();
</script>

<span
	data-slot="avatar"
	data-size={size}
	aria-hidden="true"
	class="group/avatar relative flex size-8 shrink-0 rounded-full select-none after:absolute after:inset-0 after:rounded-full after:border after:border-border after:mix-blend-darken data-[size=sm]:size-6 dark:after:mix-blend-lighten"
>
	<span
		data-slot="avatar-fallback"
		class="flex size-full items-center justify-center rounded-full font-semibold {size === 'sm'
			? 'text-[10px]'
			: 'text-xs'} {person.colorClass}"
	>
		{person.initials}
	</span>
</span>
