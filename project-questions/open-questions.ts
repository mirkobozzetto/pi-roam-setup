// A project's open requests that the person may answer, the oldest first: from Pi's Inbox, read again only when it says
// something changed (an answer, a refusal, a withdrawal, an expiry, a new one). Nothing is kept beside it.

import { type ChildRow, RequestInbox, type RequestView, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo, useState } from "react";
import { ofProject } from "./belongs.ts";

export type OpenQuestions =
	| { readonly kind: "loading" }
	| { readonly kind: "failed"; readonly error: string }
	| { readonly kind: "ready"; readonly rows: readonly RequestView[] };

const MINE = {};
const REVISION = ["revision"] as const;
/** The most a page of the Inbox gives, newest first. */
const NEWEST = { limit: 100 };
const LOADING: OpenQuestions = { kind: "loading" };

/** `children`: what lives right in `project`, its sessions among them. */
export function useOpenQuestions(project: WorkspaceId, children: readonly ChildRow[]): OpenQuestions {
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
		const sessions = children.flatMap((row) => (row.kind === SessionWorkspace.name ? row.workspace : []));
		return { kind: "ready", rows: ofProject(read.rows, project, new Set(sessions)) };
	}, [inbox, read, project, children]);
}
