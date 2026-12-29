// The open requests that the person may answer, the oldest first, in every project: from Pi's Inbox, read again only
// when it says something changed (an answer, a refusal, a withdrawal, an expiry, a new one). Nothing is kept beside it.

import { PI_WORKSPACE, RequestInbox, type RequestView, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useAction, useHeld, useRolePlaces } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo, useState } from "react";

/** A session or a project: its name, and the place it is in. */
export type Place = { readonly name: string; readonly inside: WorkspaceId | undefined };

export type OpenRequests =
	| { readonly kind: "loading" }
	| { readonly kind: "failed"; readonly error: string }
	| { readonly kind: "ready"; readonly rows: readonly RequestView[] };

const MINE = {};
const EVERY_PLACE = {};
const REVISION = ["revision"] as const;
/** The most a page of the Inbox gives, newest first. */
const NEWEST = { limit: 100 };
const LOADING: OpenRequests = { kind: "loading" };

/** Every live place by its id; `undefined` while they load. */
export function usePlaces(): ReadonlyMap<WorkspaceId, Place> | undefined {
	const list = useRolePlaces(PI_WORKSPACE, EVERY_PLACE);
	const rows = list.kind === "ready" ? list.rows : undefined;
	return useMemo(
		() =>
			rows &&
			new Map(rows.map(({ workspace, name, path }) => [workspace, { name, inside: path.at(-2)?.workspace }])),
		[rows],
	);
}

/** Without those of an archived session: nobody waits for them there. */
export function useOpenRequests(places: ReadonlyMap<WorkspaceId, Place> | undefined): OpenRequests {
	const inbox = useHeld(RequestInbox, MINE, REVISION);
	const held = inbox.kind === "ready" ? inbox.held : undefined;
	const revision = held?.data.revision;
	const { overlap } = useAction(held);
	const [read, setRead] = useState(LOADING);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new revision is what makes the list worth reading again.
	useEffect(() => {
		if (held === undefined) return;
		let latest = true;
		void overlap((ctx) => held.plain.actionablePage(NEWEST, ctx)).then((reply) => {
			if (latest) setRead(reply.kind === "done" ? { kind: "ready", rows: reply.value.rows } : reply);
		});
		return () => {
			latest = false;
		};
	}, [held, revision, overlap]);
	return useMemo(() => {
		if (inbox.kind === "failed") return { kind: "failed", error: inbox.error };
		if (read.kind !== "ready") return read;
		if (places === undefined) return LOADING;
		const live = ({ available, conversation }: RequestView) =>
			available && (conversation === undefined || places.has(conversation.session));
		return { kind: "ready", rows: read.rows.filter(live).reverse() };
	}, [inbox, read, places]);
}
