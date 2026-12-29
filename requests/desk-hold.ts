// The page's hold of the desk: what waits in its project and the scripts there, and what the person does to them.

import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import { isOf, type Places } from "./open-requests.ts";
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

export function useDesk(project: WorkspaceId, places: Places): DeskHold {
	const hold = useHeld(RequestsDesk, ALL, SHOWN);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const { overlap, error } = useAction(held);
	const all = held?.data.shown;
	const shown = useMemo(() => {
		if (all === undefined || places === undefined) return undefined;
		const here = ({ session }: { readonly session: WorkspaceId | null }) => isOf(project, places, session, all.main);
		return {
			...all,
			todo: all.todo.filter(here),
			waiting: all.waiting.filter(here),
			scripts: all.scripts.filter(here),
		};
	}, [all, places, project]);
	return {
		shown,
		failed: error !== undefined,
		tick: (line, done) => void overlap((ctx) => held?.plain.tick({ line, done }, ctx)),
		stop: (script) => void overlap((ctx) => held?.plain.stop({ script }, ctx)),
	};
}
