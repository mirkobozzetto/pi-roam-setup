// The pane in use shows a line, and Pi's own pane keys (go to a pane, zoom it, close it) work in two places that keep
// their keys to themselves: a widget's frame, and a terminal for Ctrl+Space and Ctrl+Tab, which it takes for itself.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { useEffect } from "react";
import { isTaken, keyOf, passKeys } from "./frame-keys.ts";
import styles from "./web.module.css";

export default defineFacet((_host, self) => {
	pageHold(self, Zones);
});

function Zones() {
	useEffect(() => {
		const ended = new AbortController();
		const { signal } = ended;
		document.documentElement.classList.add(styles.zones);
		signal.addEventListener("abort", () => document.documentElement.classList.remove(styles.zones));
		// A press in a frame reaches the page only as the window losing the focus to it.
		addEventListener("blur", () => setTimeout(enteredFrame), { signal });
		// Pressed before it loaded, a widget didn't hear what it was told.
		document.addEventListener("load", (event) => event.target === focusedFrame() && enteredFrame(), {
			signal,
			capture: true,
		});
		addEventListener("message", heard, { signal });
		addEventListener("keydown", kept, { signal, capture: true });
		return () => ended.abort();
	}, []);
	return null;
}

const bodyAround = (element: Element | null) => element?.closest<HTMLElement>("[data-pane-body]") ?? undefined;

/** The frame that has the focus, in a pane. */
function focusedFrame(): HTMLIFrameElement | undefined {
	const frame = document.activeElement;
	return frame instanceof HTMLIFrameElement && bodyAround(frame) ? frame : undefined;
}

/** Its pane becomes the one in use, as a press in it would do, and its widget passes the pane keys on. */
function enteredFrame() {
	const frame = focusedFrame();
	if (frame === undefined) return;
	passKeys(frame);
	// Only once: the press moves the focus to the pane's body, and giving it back comes through here again.
	if (frame.closest("[data-pane-group]")?.matches("[data-focused]") !== false) return;
	bodyAround(frame)?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
	if (document.activeElement !== frame) frame.focus();
}

/** A pane key pressed in a widget: pressed again on its pane, where Pi hears it. */
function heard(event: MessageEvent) {
	const key = keyOf(event.data);
	const frame = focusedFrame();
	if (key === undefined || frame === undefined || event.source !== frame.contentWindow) return;
	pressAround(frame, key);
}

/**
 * Ctrl+Space or Ctrl+Tab in a terminal: pressed on its pane instead. So is a pane key the page hears for a widget: a press right as
 * the widget shows may leave the browser's keys with the page, though the widget has the focus.
 */
function kept(event: KeyboardEvent) {
	const at = event.target;
	if (at instanceof HTMLIFrameElement) {
		if (!isTaken(event)) return;
	} else {
		if (!event.ctrlKey || event.metaKey || event.altKey || !["Space", "Tab"].includes(event.code)) return;
		if (!(at instanceof HTMLTextAreaElement) || at.closest("[data-composer]")) return;
	}
	if (bodyAround(at) === undefined) return;
	event.preventDefault();
	event.stopImmediatePropagation();
	pressAround(at, event);
}

/** Presses `key` on the pane around `element`, which has the focus again once the key did its work, if still in use. */
function pressAround(element: HTMLElement, key: KeyboardEventInit) {
	const body = bodyAround(element);
	if (body === undefined) return;
	// A terminal takes the focus back from its pane's body on hearing `focus`: this one it doesn't hear.
	const unheard = (event: FocusEvent) => event.stopImmediatePropagation();
	addEventListener("focus", unheard, true);
	body.focus({ preventScroll: true });
	removeEventListener("focus", unheard, true);
	const { key: name, code, metaKey, ctrlKey, altKey, shiftKey } = key;
	const init = { key: name, code, metaKey, ctrlKey, altKey, shiftKey, bubbles: true, cancelable: true };
	body.dispatchEvent(new KeyboardEvent("keydown", init as KeyboardEventInit));
	const giveBack = () =>
		setTimeout(() => document.activeElement === body && element.isConnected && element.focus(), 50);
	if (code !== "Space") return void giveBack();
	// The first key of two: the next one is Pi's too.
	const followed = (next: KeyboardEvent) => {
		if (["Control", "Shift", "Alt", "Meta"].includes(next.key)) return;
		removeEventListener("keydown", followed, true);
		giveBack();
	};
	addEventListener("keydown", followed, true);
}
