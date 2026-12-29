// What a project's page shows: which place each thing comes from, and the open requests that the person may answer
// there, the oldest first, from Pi's Inbox, read again only
// when it says something changed (an answer, a refusal, a withdrawal, an expiry, a new one). Nothing is kept beside it.

import { PI_WORKSPACE, RequestInbox, type RequestView, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { useAction, useHeld, useRolePlaces } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo, useState } from "react";

/** A session or a project: its name, the place it is in, and the projects around it, itself if it is one. */
export type Place = {
	readonly name: string;
	readonly inside: WorkspaceId | undefined;
	readonly projects: readonly WorkspaceId[];
};
export type Places = ReadonlyMap<WorkspaceId, Place> | undefined;

/**
 * Whether what comes from `session` shows in `project`: it is in it, at any depth. An archived session's goes where
 * `main` is, which is told in its stead. What is in no project shows in all of them, or nobody would see it.
 */
export function isOf(
	project: WorkspaceId,
	places: Places,
	session: WorkspaceId | null | undefined,
	main?: WorkspaceId | null,
): boolean {
	if (places === undefined) return false;
	const place = (session && places.get(session)) || (main && places.get(main)) || undefined;
	return place === undefined || place.projects.length === 0 || place.projects.includes(project);
}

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
export function usePlaces(): Places {
	const list = useRolePlaces(PI_WORKSPACE, EVERY_PLACE);
	const rows = list.kind === "ready" ? list.rows : undefined;
	return useMemo(() => {
		if (rows === undefined) return;
		const projects = new Set(rows.flatMap(({ workspace, kind }) => (kind === Project.name ? workspace : [])));
		return new Map(
			rows.map(({ workspace, name, path }) => [
				workspace,
				{
					name,
					inside: path.at(-2)?.workspace,
					projects: path.flatMap((step) => (projects.has(step.workspace) ? step.workspace : [])),
				},
			]),
		);
	}, [rows]);
}

/** Those of `project`, without an archived session's: nobody waits for them there. */
export function useOpenRequests(project: WorkspaceId, places: Places): OpenRequests {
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
		const live = ({ available, conversation, workspace }: RequestView) =>
			available &&
			(conversation === undefined || places.has(conversation.session)) &&
			isOf(project, places, conversation?.session ?? workspace);
		return { kind: "ready", rows: read.rows.filter(live).reverse() };
	}, [inbox, read, places, project]);
}
