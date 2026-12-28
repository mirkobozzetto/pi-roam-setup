// The Mac app's back and forward arrows are drawn by the app, outside the page: Pi has no command behind them to give a
// key to. These two commands move through the same history. On a Mac only: elsewhere Ctrl+arrow moves by a word, and
// the browser has Alt+arrow for this.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	ChevronLeftIcon,
	ChevronRightIcon,
	type Command,
	command,
	pageHold,
	useCommand,
	useKeyMatch,
} from "@earendil-works/pi-roam/v1/web";
import { useEffect } from "react";
import { messages } from "./messages.ts";
import { historyKeysPlugin } from "./plugin.ts";

const Back: Command = {
	id: historyKeysPlugin.id("back"),
	title: messages.message("back"),
	icon: ChevronLeftIcon,
	keys: [{ key: "mod+left", platform: "mac" }],
};

const Forward: Command = {
	id: historyKeysPlugin.id("forward"),
	title: messages.message("forward"),
	icon: ChevronRightIcon,
	keys: [{ key: "mod+right", platform: "mac" }],
};

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	command(self, Back);
	command(self, Forward);
	pageHold(self, HistoryKeys);
});

function HistoryKeys() {
	useCommand(Back, () => history.back());
	useCommand(Forward, () => history.forward());
	const isBack = useKeyMatch(Back);
	const isForward = useKeyMatch(Forward);
	useEffect(() => {
		// Pi's dispatcher listens on the window, one step after the document: stopped here, the key is the field's alone.
		const pressed = (event: KeyboardEvent) => {
			if ((isBack(event) || isForward(event)) && writing(event.target)) event.stopPropagation();
		};
		document.addEventListener("keydown", pressed);
		return () => document.removeEventListener("keydown", pressed);
	}, [isBack, isForward]);
	return null;
}

const NO_TEXT = ":not([type=button], [type=checkbox], [type=radio], [type=range])";

/** Whether `target` is a text field with something in it, a line break or an editor's invisible filler aside. */
function writing(target: EventTarget | null): boolean {
	if (!(target instanceof Element)) return false;
	if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)
		return target.matches(NO_TEXT) && target.value !== "";
	const field = target.closest(`[contenteditable]:not([contenteditable="false"]), [role="textbox"]`);
	return field !== null && /[^\n\u200b\ufeff]/.test(field.textContent);
}
