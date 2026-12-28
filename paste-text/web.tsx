// Pi's message field turns a pasted text of more than 10 lines into a chip, unless it comes with Cmd+Shift+V (Ctrl
// elsewhere): then the text goes in as text. Here a long paste comes with that key, however the person pasted.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { useEffect } from "react";

/** Past this many lines a text stays a chip: a whole log would bury the message, and the field is no reader. */
const MAX_LINES = 300;

export default defineFacet((_host, self) => {
	pageHold(self, PasteText);
});

function PasteText() {
	useEffect(() => {
		addEventListener("paste", pasted, true);
		return () => removeEventListener("paste", pasted, true);
	}, []);
	return null;
}

/** Whether Pi would make a chip of `text`, and it is worth showing. A shorter one keeps the mentions copied with it. */
function long(text: string): boolean {
	const lines = text.split("\n").length;
	return lines > 10 && lines <= MAX_LINES;
}

function pasted(event: ClipboardEvent) {
	const { target, clipboardData } = event;
	if (!(target instanceof Element) || clipboardData === null || clipboardData.files.length > 0) return;
	const field = target.closest(`[data-composer] [role="textbox"]`);
	if (field === null || !long(clipboardData.getData("text/plain"))) return;
	// The field notes the key first, then leaves a cancelled one alone, as Pi's shortcuts do: it only says how to paste.
	const key = new KeyboardEvent("keydown", {
		key: "v",
		code: "KeyV",
		metaKey: true,
		ctrlKey: true,
		shiftKey: true,
		bubbles: true,
		cancelable: true,
	});
	const cancel = (each: Event) => each === key && each.preventDefault();
	addEventListener("keydown", cancel, true);
	field.dispatchEvent(key);
	removeEventListener("keydown", cancel, true);
}
