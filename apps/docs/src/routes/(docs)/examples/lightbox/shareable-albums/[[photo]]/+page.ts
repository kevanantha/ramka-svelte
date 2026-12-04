import { error } from '@sveltejs/kit';
import { albums, findPhoto } from '../albums';
import type { EntryGenerator, PageLoad } from './$types';

/**
 * Photo links open the viewer on that photo. The original reads a `?photo=`
 * search param on the server; a prerendered page can't read search params,
 * so here the photo is an optional route param instead:
 * `/examples/lightbox/shareable-albums` renders the feed and
 * `/examples/lightbox/shareable-albums/mountains-3` is the same page with the
 * viewer already open in its HTML. One route (one page component) for both
 * URL shapes, so the viewer never remounts while it rewrites the URL.
 */

/** Prerender the feed plus every photo link (triggers aren't links). */
export const entries: EntryGenerator = () => [
	{ photo: undefined },
	...albums.flatMap((album) => album.photos.map((photo) => ({ photo: photo.id })))
];

export const load: PageLoad = ({ params }) => {
	// Unknown photo ids 404 like any other dynamic route.
	if (params.photo !== undefined && !findPhoto(params.photo)) error(404, 'Not found');
};
