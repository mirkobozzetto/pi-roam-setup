// While the page draws, the row under a session's message box is wrapped (`wrap.ts`) with one that has the button before
// the pickers. Nothing else of the row changes, whoever draws it.

import { contribute, defineFacet, Translations, type Writable } from "@earendil-works/pi-roam/v1";
import { Components, pageHold, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { ComposerFooterView, type ComposerFooterViewProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ComponentType, isValidElement, useLayoutEffect } from "react";
import { AccountButton, type AccountButtonProps } from "./button.tsx";
import { messages } from "./messages.ts";
import { githubAccountPlugin } from "./plugin.ts";
import { wrapIn } from "./wrap.ts";

export default defineFacet((host, self) => {
	self.contribute(Translations, messages.translations);
	// This plugin's own components: always none. A new empty list makes the registry's value anew, so the rows drawn
	// before the wrap draw again.
	let entries: Writable<readonly never[]> | undefined;
	contribute(host, githubAccountPlugin.id("redraw"), (object) => {
		entries = object.writable<readonly never[]>([]);
		object.contribute(Components, entries);
	});
	const redraw = () => {
		try {
			entries?.set([]);
		} catch {
			// Its object ended: its entries left the registry, whose readers drew again for that.
		}
	};
	pageHold(self, function GithubAccount() {
		const entry = useRegistry(Components)?.get(ComposerFooterView.name)?.value;
		useLayoutEffect(() => {
			const undo = wrapIn<(props: ComposerFooterViewProps) => unknown>(
				entry,
				"component",
				(row, holds) => withButton(row as ComponentType<ComposerFooterViewProps>, holds) as typeof row,
			);
			if (undo === undefined) return;
			redraw();
			return () => {
				undo();
				redraw();
			};
		}, [entry]);
		return null;
	});
});

function withButton(Row: ComponentType<ComposerFooterViewProps>, holds: () => boolean) {
	return function RowWithAccount(props: ComposerFooterViewProps) {
		const { pickers, figures } = props;
		// Pi names the row's session only to the figures it hands over. Without it, the row stays as it is.
		const { session } = isValidElement<Partial<AccountButtonProps>>(figures) ? figures.props : {};
		if (!holds() || session === undefined) return <Row {...props} />;
		return (
			<Row
				{...props}
				pickers={
					<>
						<AccountButton session={session} />
						{pickers}
					</>
				}
			/>
		);
	};
}
