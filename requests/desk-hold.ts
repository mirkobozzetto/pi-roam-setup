// The page's hold of the desk: what waits and the scripts, and what the person does to them.

import { useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { RequestsDesk, type Shown } from "./own.ts";

const ALL = {};
const SHOWN = ["shown"] as const;

export type DeskHold = {
	/** `undefined`: not read yet, or not this person's to see. */
	readonly shown: Shown | undefined;
	/** The last thing done didn't reach the server. */
	readonly failed: boolean;
	readonly tick: (line: string, done: boolean) => void;
	readonly stop: (script: string) => void;
};

export function useDesk(): DeskHold {
	const hold = useHeld(RequestsDesk, ALL, SHOWN);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const { overlap, error } = useAction(held);
	return {
		shown: held?.data.shown,
		failed: error !== undefined,
		tick: (line, done) => void overlap((ctx) => held?.plain.tick({ line, done }, ctx)),
		stop: (script) => void overlap((ctx) => held?.plain.stop({ script }, ctx)),
	};
}
