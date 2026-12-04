<!--
  One Root for the whole chat. Opening, swiping and closing never re-render
  the feed: the rows don't read lightbox state. Only the open message's
  Triggers and the viewer (which reads the payload) update.
-->
<script lang="ts">
	import * as Lightbox from 'ramka-svelte/lightbox';
	import { untrack } from 'svelte';
	import { triggerFocusClass } from '#lib/components/chrome.js';
	import { blurPlaceholderStyle, clearBlurPlaceholder } from '#lib/blur-placeholder.js';
	import ChatViewer from './ChatViewer.svelte';
	import ParticipantAvatar from './ParticipantAvatar.svelte';
	import {
		conversation,
		conversationPhotoCount,
		participantById,
		participants,
		rowOfImage,
		type ChatImage,
		type ChatMessage
	} from './chat-data';
	import { VISIBLE_TILES, messagePayloads, type ViewerPayload } from './chat-payload';
	import { Virtualizer } from './virtualizer.svelte';

	function estimateRowSize(message: ChatMessage): number {
		const name = message.author !== 'me' && message.startsRun ? 18 : 0;
		const text = message.text ? 44 : 0;
		const photos = message.images.length === 0 ? 0 : message.images.length === 1 ? 300 : 248;
		return 8 + name + text + photos;
	}

	const virtualizer = new Virtualizer({
		count: conversation.length,
		estimateSize: (index) => estimateRowSize(conversation[index]!),
		overscan: 4
	});

	// The close morph needs its trigger on screen. When the photo being viewed
	// belongs to a row the virtualizer has unmounted, bring that row back;
	// Ramka waits for its trigger to mount.
	function reveal({ itemId }: { itemId: string }) {
		const row = rowOfImage.get(itemId);
		if (row !== undefined) virtualizer.scrollToIndex(row, { align: 'center' });
	}

	// Chats open at the newest message.
	$effect(() => {
		untrack(() => virtualizer.scrollToIndex(conversation.length - 1, { align: 'end' }));
	});

	/**
	 * Outer corners of a grid tile; inner edges stay square. The radius must
	 * live on the Trigger, not just the grid's clip: the morph reads it from
	 * there.
	 */
	function tileCornerClass(index: number, count: number): string {
		if (count === 2) return index === 0 ? 'rounded-l-2xl' : 'rounded-r-2xl';
		if (count === 3) return ['rounded-l-2xl', 'rounded-tr-2xl', 'rounded-br-2xl'][index]!;
		return ['rounded-tl-2xl', 'rounded-tr-2xl', 'rounded-bl-2xl', 'rounded-br-2xl'][index]!;
	}
</script>

<!-- Photos behind "+N" have no tile; closing on one lands on the closest tile
     before it, the "+N" one. -->
<Lightbox.Root
	morphTo="closest"
	scrollTriggerIntoView={[
		{ type: 'onChange', behavior: 'instant', reveal },
		{ type: 'onOpenComplete', behavior: 'instant', reveal },
		{ type: 'onClose', behavior: 'instant', reveal }
	]}
>
	<div
		class="mx-auto flex h-[80vh] max-w-xl flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-950"
	>
		<div
			class="flex items-center gap-3 border-b border-neutral-200 px-4 py-3 dark:border-neutral-800"
		>
			<div
				aria-hidden="true"
				data-slot="avatar-group"
				class="group/avatar-group flex -space-x-2 *:data-[slot=avatar]:ring-2 *:data-[slot=avatar]:ring-background"
			>
				{#each participants as person (person.id)}
					<ParticipantAvatar {person} />
				{/each}
			</div>
			<div class="min-w-0">
				<div class="truncate text-sm font-semibold text-neutral-900 dark:text-neutral-50">
					Lisbon trip
				</div>
				<div class="text-[11px] text-neutral-500">
					{participants.length + 1} people · {conversation.length.toLocaleString('en-US')} messages ·
					{conversationPhotoCount.toLocaleString('en-US')} photos
				</div>
			</div>
		</div>

		<div
			{@attach virtualizer.scrollElement}
			class="relative flex-1 overflow-y-auto overscroll-contain px-3"
			aria-label="Messages"
		>
			<div class="relative w-full" style:height="{virtualizer.totalSize}px">
				{#each virtualizer.rows as row (conversation[row.index]!.id)}
					<div
						data-index={row.index}
						{@attach virtualizer.measure}
						class="absolute inset-x-0 top-0"
						style:transform="translateY({row.start}px)"
					>
						{@render messageRow(conversation[row.index]!)}
					</div>
				{/each}
			</div>
			<div class="pointer-events-none sticky bottom-2 flex justify-center">
				<span
					class="rounded-full bg-neutral-900/70 px-2.5 py-1 font-mono text-[10px] text-white tabular-nums dark:bg-white/15"
				>
					{virtualizer.rows.length} of {conversation.length} rows mounted
				</span>
			</div>
		</div>
	</div>
	<ChatViewer />
</Lightbox.Root>

{#snippet messageRow(message: ChatMessage)}
	{@const sender = participantById.get(message.author)}
	{#if !sender}
		<div class="py-1">{@render messageBody(message, true)}</div>
	{:else}
		<div class="flex items-end gap-2 py-1">
			<ParticipantAvatar person={sender} />
			<div class="min-w-0 flex-1">
				<div class={message.startsRun ? 'px-3 pb-1 text-[11px] text-neutral-500' : 'sr-only'}>
					{sender.name}
				</div>
				{@render messageBody(message, false)}
			</div>
		</div>
	{/if}
{/snippet}

{#snippet messageBody(message: ChatMessage, mine: boolean)}
	<div class="flex flex-col gap-1 {mine ? 'items-end' : 'items-start'}">
		{#if message.images.length > 0}
			{@render photoGrid(message, messagePayloads.get(message.id)!)}
		{/if}
		{#if message.text}
			<div
				class="max-w-[75%] rounded-[18px] px-3.5 py-2 text-sm leading-snug {mine
					? 'rounded-br-[4px] bg-blue-500 text-white'
					: 'rounded-bl-[4px] bg-neutral-200 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100'}"
				title={message.time}
			>
				{message.text}
			</div>
		{/if}
	</div>
{/snippet}

{#snippet photoGrid(message: ChatMessage, payload: ViewerPayload)}
	{@const images = message.images}
	{@const count = images.length}
	{@const hidden = count - VISIBLE_TILES}
	{#if count === 1}
		{@const image = images[0]!}
		{@render photoTrigger({
			image,
			payload,
			label: `Open ${image.alt}`,
			sizes: '240px',
			className: 'block w-[240px] overflow-hidden rounded-2xl',
			imageClassName: 'block h-auto w-full'
		})}
	{:else}
		<div
			class="grid w-[260px] gap-0.5 overflow-hidden rounded-2xl {count === 2
				? 'h-[150px] grid-cols-2 grid-rows-1'
				: 'h-[240px] grid-cols-2 grid-rows-2'}"
		>
			{#each images.slice(0, VISIBLE_TILES) as image, i (image.id)}
				{@const overflow = i === VISIBLE_TILES - 1 && hidden > 0}
				{@const tall = count === 3 && i === 0}
				{@render photoTrigger({
					image,
					payload,
					// Crossfade so the "+N" overlay dissolves into the photo instead
					// of popping.
					crossfade: overflow ? 'both' : undefined,
					label: overflow ? `Open ${image.alt}, ${hidden} more` : `Open ${image.alt}`,
					// Half-width tiles; the tall one is cropped from a full-height image.
					sizes: tall ? '260px' : '130px',
					className: `relative block size-full overflow-hidden ${tileCornerClass(i, count)} ${tall ? 'row-span-2' : ''}`,
					imageClassName: 'block size-full object-cover',
					overlayCount: overflow ? hidden : undefined
				})}
			{/each}
		</div>
	{/if}
{/snippet}

{#snippet photoTrigger(tile: {
	image: ChatImage;
	payload: ViewerPayload;
	crossfade?: 'both';
	label: string;
	sizes: string;
	className: string;
	imageClassName: string;
	overlayCount?: number;
})}
	<!-- scroll-mt / scroll-mb: room when Ramka scrolls the trigger into view,
	     clear of the list's edge on top, and of the sticky "rows mounted" pill
	     at the bottom. -->
	<Lightbox.Trigger
		itemId={tile.image.id}
		payload={tile.payload}
		crossfade={tile.crossfade}
		aria-label={tile.label}
		class="cursor-pointer scroll-mt-4 scroll-mb-12 border-none bg-neutral-200 p-0 dark:bg-neutral-800 {triggerFocusClass} {tile.className}"
	>
		{#snippet children({ image })}
			{@const photo = tile.image.photo}
			<!-- Rows mount as they scroll in; lazy loading would fetch them late. -->
			<img
				{@attach image}
				{@attach clearBlurPlaceholder}
				src={photo.thumb}
				srcset="{photo.thumb} {photo.thumbWidth}w, {photo.src} {photo.width}w"
				sizes={tile.sizes}
				width={photo.width}
				height={photo.height}
				alt=""
				loading="eager"
				decoding="async"
				draggable="false"
				style={blurPlaceholderStyle(photo)}
				class={tile.imageClassName}
			/>
			{#if tile.overlayCount !== undefined}
				<span
					class="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 text-2xl font-semibold text-white"
				>
					+{tile.overlayCount}
				</span>
			{/if}
		{/snippet}
	</Lightbox.Trigger>
{/snippet}
