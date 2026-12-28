// The session composer's footer row, as Pi draws it, with the gauge before its figures.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, componentOf } from "@earendil-works/pi-roam/v1/web";
import { ComposerFooterView, type ComposerFooterViewProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { isValidElement } from "react";
import { Gauge, type GaugeProps } from "./gauge.tsx";
import { messages } from "./messages.ts";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	self.contribute(Components, [componentOf(ComposerFooterView, Footer, { replaces: true })]);
});

function Footer(props: ComposerFooterViewProps) {
	const { BuiltIn, figures } = props;
	// Pi names the row's session only to the figures it hands over. Without it, the row is Pi's own.
	const at = isValidElement<Partial<GaugeProps>>(figures) ? figures.props : {};
	if (at.session === undefined || at.conversation === undefined) return <BuiltIn {...props} />;
	return (
		<BuiltIn
			{...props}
			figures={
				<>
					<Gauge conversation={at.conversation} session={at.session} />
					{figures}
				</>
			}
		/>
	);
}
