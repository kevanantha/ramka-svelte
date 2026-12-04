import {
	conversation,
	me,
	participantById,
	type ChatImage,
	type ChatParticipant
} from './chat-data';

/**
 * What a Trigger hands the viewer: the photos of the gallery it opens, in the
 * order the viewer should show them. Here that is the full image list. A real
 * client can just as well pass `{ messageId }` and read its own cache.
 */
export interface ViewerPayload {
	images: readonly ChatImage[];
	/** Who sent the message, shown in the viewer's top-left corner. */
	sender: ChatParticipant;
	sentAt: string;
}

export const VISIBLE_TILES = 4;

function formatTime(time: string): string {
	// Fixed zone, so the server and client render the same string.
	return new Date(`${time.replace(' ', 'T')}Z`).toLocaleString('en-US', {
		month: 'short',
		day: 'numeric',
		hour: 'numeric',
		minute: '2-digit',
		timeZone: 'UTC'
	});
}

// Stable payload objects, so a trigger re-render never looks like a new gallery.
export const messagePayloads = new Map<string, ViewerPayload>(
	conversation.map((message) => [
		message.id,
		{
			images: message.images,
			sender: participantById.get(message.author) ?? me,
			sentAt: formatTime(message.time)
		}
	])
);
