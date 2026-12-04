<!--
	An open dialog whose two reachable buttons are surrounded by controls a
	focus guard must skip: roving (`tabindex="-1"`), hidden, disabled, inert.
-->
<script lang="ts">
	import * as Lightbox from '../../../../lib/lightbox';
</script>

<Lightbox.Root open value="0">
	<Lightbox.Portal>
		<Lightbox.Content data-testid="content" aria-label="Guard skip test">
			<button type="button" tabindex={-1}>Roving tab</button>
			<button type="button" style="display: none">Hidden</button>
			<div style="display: none">
				<button type="button">Hidden parent</button>
			</div>
			<fieldset disabled>
				<button type="button">Disabled fieldset</button>
			</fieldset>
			<div inert>
				<button type="button">Inactive item</button>
			</div>
			<button data-testid="first" type="button">First</button>
			<button data-testid="last" type="button">Last</button>
			<button type="button" style="visibility: hidden">Invisible</button>
			<button type="button" tabindex={-1}>Roving tab</button>
		</Lightbox.Content>
	</Lightbox.Portal>
</Lightbox.Root>
