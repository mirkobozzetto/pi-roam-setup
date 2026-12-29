// Where the page of what waits is: a view of a project, and its page in the coding app at a piece of its own.
//
// `?view=` alone would show the view with no app, so without the sidebar. The piece is session-tabs' too (places.ts),
// which keeps its row there; each plugin is bundled apart, so both write it down.

import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import type { Destination, Target } from "@earendil-works/pi-roam/v1/web";
import { requestsPlugin } from "./plugin.ts";

export const RequestsView = requestsPlugin.view("requests");

const PIECE = "~requests";

export const requestsAt = (project: WorkspaceId): readonly [Target, Destination] => [
	{ kind: "workspace", workspace: project },
	{ kind: "app", app: CodingApp, piece: [PIECE] },
];

/** Whether a hosted view of `target` at `piece` is this page. */
export const areRequests = (target: Target | undefined, piece: readonly string[] | undefined) =>
	target?.kind === "workspace" && piece?.[0] === PIECE;
