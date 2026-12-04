// Port of ramka's `identity-api-ssr.test.tsx`.
//
// Server rendering of a deep link by `itemId`: the server has no registered
// Items yet, so Root's `itemIds` is the only way to place the active item.
//
// Svelte: rendered with `svelte/server` (the body is what the original's
// `renderToString` returns).
import { describe, expect, it } from 'vitest';
import { renderBodyToString } from './ssr-test-utils';

import Page from './fixtures/identity/DeepLinkPage.svelte';

const renderToString = renderBodyToString;

const IDS = ['sea', 'sky', 'sand'] as const;

function attrsOf(html: string, tag: string, testid: string): string {
	const chunk = html
		.split(`<${tag}`)
		.slice(1)
		.find((c) => c.slice(0, c.indexOf('>')).includes(`data-testid="${testid}"`));
	expect(chunk, `${tag} ${testid} in server HTML`).toBeTruthy();
	return chunk!.slice(0, chunk!.indexOf('>'));
}

describe('server rendering a deep link by itemId', () => {
	it('stamps data-morph-target on the trigger named by defaultValue', () => {
		const html = renderToString(Page, { props: { ids: IDS, itemIds: IDS } });
		expect(attrsOf(html, 'button', 't-sky')).toContain('data-morph-target');
		expect(attrsOf(html, 'button', 't-sea')).not.toContain('data-morph-target');
		expect(attrsOf(html, 'button', 't-sand')).not.toContain('data-morph-target');
	});

	it('places the counter at the item named by defaultValue when itemIds is passed', () => {
		const html = renderToString(Page, { props: { ids: IDS, itemIds: IDS } });
		expect(html).toContain('2 / 3');
	});

	it('marks the active trigger without itemIds', () => {
		const html = renderToString(Page, { props: { ids: IDS } });
		expect(attrsOf(html, 'button', 't-sky')).toContain('data-morph-target');
	});
});
