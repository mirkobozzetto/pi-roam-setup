// From one answered request to the next: what was sent from where, and the focus in the next card once it is drawn.

import { type KeyboardEvent, useEffect, useRef } from "react";

/** Where the person was in the card: writing their own words, or at a choice or a button. */
export type Where = "own" | "first";

const FIRST = "[role=radio], textarea, input, button[type=submit], button";

/** The focus stays where the person put it meanwhile: only a card that went leaves it on the page's body. */
const isFree = () => document.activeElement === null || document.activeElement === document.body;

/**
 * Follows the requests of `order`: once one sent through `sending` has left it, `next` gets the one that followed it, or
 * the first left, and `done` is called where none is.
 */
export function useOnward<Id extends string>(
	order: readonly Id[],
	next: (request: Id, where: Where, free: boolean) => void,
	done: (free: boolean) => void,
): { readonly sending: (request: Id) => void } {
	const sent = useRef<{ readonly from: Id; readonly after: readonly Id[]; readonly where: Where }>(undefined);
	useEffect(() => {
		const { from, after, where } = sent.current ?? {};
		if (from === undefined || after === undefined || where === undefined || order.includes(from)) return;
		sent.current = undefined;
		const following = after.find((each) => order.includes(each));
		if (following === undefined) done(isFree());
		else next(following, where, isFree());
	});
	return {
		sending: (request) => {
			const at = order.indexOf(request);
			sent.current = {
				from: request,
				after: [...order.slice(at + 1), ...order.slice(0, at)],
				where: document.activeElement?.matches("textarea") ? "own" : "first",
			};
		},
	};
}

/**
 * Cmd+Enter (Ctrl elsewhere) sends the form it is pressed in, from a choice as from a field. Heard on the way down: a
 * radio button keeps Enter for itself, and a field that sends on its own must not send twice.
 */
export function sendsWithEnter(event: KeyboardEvent): void {
	if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return;
	const form = event.target instanceof Element ? event.target.closest("form") : null;
	if (form === null) return;
	event.preventDefault();
	event.stopPropagation();
	form.requestSubmit();
}

/** How long a card may take to draw its form, and to draw it again once it is read. */
const DRAWN_MS = 3_000;

/**
 * Gives the focus to `card`'s field or first control, and again where the card is drawn anew under it: the browser also
 * refuses it while the answered card is just going. A press or a focus elsewhere ends it. Answers what gives up.
 */
export function focusIn(card: Element, where: Where): () => void {
	const until = performance.now() + DRAWN_MS;
	let frame = 0;
	const stop = () => {
		cancelAnimationFrame(frame);
		removeEventListener("pointerdown", stop, true);
	};
	const give = () => {
		const own = where === "own" ? card.querySelector<HTMLElement>("textarea:enabled") : null;
		(own ?? card.querySelector<HTMLElement>(FIRST))?.focus();
	};
	const keep = () => {
		if (!card.isConnected || performance.now() > until) return stop();
		if (isFree()) give();
		else if (!card.contains(document.activeElement)) return stop();
		frame = requestAnimationFrame(keep);
	};
	addEventListener("pointerdown", stop, true);
	give();
	frame = requestAnimationFrame(keep);
	return stop;
}
