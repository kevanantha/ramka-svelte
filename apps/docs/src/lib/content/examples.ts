export interface ExampleLink {
	slug: string;
	title: string;
	description: string;
}

/**
 * Example pages under `/examples/lightbox/<slug>` (descriptions as in the
 * original; the example pages are ported separately).
 */
export const lightboxExamples: ExampleLink[] = [
	{
		slug: 'photos-app',
		title: 'Photos app',
		description:
			'macOS Photos–style square grid under a sticky, blurred toolbar with a fade gradient and "Library" title.'
	},
	{
		slug: 'photos-app-rtl',
		title: 'Photos app (RTL)',
		description:
			'The same photos app mirrored for a right-to-left locale — dir="rtl" on Lightbox.Root mirrors navigation, the thumbnail strip, and the arrow keys.'
	},
	{
		slug: 'infinite-scroll',
		title: 'Infinite scroll',
		description:
			'An endless feed where the lightbox paginates too — one photo array drives grid tiles and slides; the grid keeps a few screens of photos loaded below the viewport, and onValueChange fetches ahead inside the open viewer, appending to Root itemIds. Lightbox.VirtualSlides and a virtualized grid keep only nearby slides and tiles mounted however long the feed gets; a reveal callback brings the viewed photo’s row back for the close morph.'
	},
	{
		slug: 'intercepted-routes',
		title: 'Intercepted routes',
		description:
			'The nextgram pattern with a morph: tiles are Triggers rendered as Links, so a click morphs the viewer open and soft-navigates to the intercepted (.)photos/[id] route in a @modal slot — Back and Forward close and reopen it, hard loads get a standalone photo page (one URL, two presentations).'
	},
	{
		slug: 'shared-lightbox',
		title: 'Shared lightbox',
		description:
			'One lightbox, many galleries: a 1,000-message chat with a single Root, where each trigger carries its message as a payload. The feed is virtualized, so triggers mount and unmount as you scroll; a reveal callback on scrollTriggerIntoView brings a row back for the close morph, and "+N" grids close onto their tile.'
	},
	{
		slug: 'shareable-albums',
		title: 'Shareable albums',
		description:
			'A photo journal where every photo in every album has its own link, and all albums share one Root. A link renders the viewer already open from the server, with defaultPayload naming the album no Trigger was tapped for; Back and Forward reopen albums with handle.open.'
	},
	{
		slug: 'curated-grid',
		title: 'Curated grid',
		description:
			"A vacation-rental cover grid showing the host's five picks from a 21-photo tour. Photos without a tile close onto the last tile through overflowItemIds, crossfading, while the five picks morph back to their own tiles."
	},
	{
		slug: 'film-trailers',
		title: 'Film trailers',
		description: 'Movie posters morph into a fullscreen <video> that auto-plays on becoming active.'
	},
	{
		slug: '3d-models',
		title: '3D models',
		description:
			'Three.js product grid with Lightbox.Slides — onBeforeOpen preheats GLBs before the morph; shared orbit with each trigger.'
	}
];
