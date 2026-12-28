// Where a project's questions are: a view of the project, and its page in the coding app at a piece of its own.
//
// `?view=` alone would show the view with no app, so without the sidebar. The piece is session-tabs' too (places.ts),
// which keeps its row there; each plugin is bundled apart, so both write it down.

import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import type { Destination, Target } from "@earendil-works/pi-roam/v1/web";
import { projectQuestionsPlugin } from "./plugin.ts";

export const QuestionsView = projectQuestionsPlugin.view("questions");

const PIECE = "~questions";

export const questionsAt = (project: WorkspaceId): readonly [Target, Destination] => [
	{ kind: "workspace", workspace: project },
	{ kind: "app", app: CodingApp, piece: [PIECE] },
];

/** Whether a hosted view of `target` at `piece` is a project's questions. */
export const areQuestions = (target: Target | undefined, piece: readonly string[] | undefined) =>
	target?.kind === "workspace" && piece?.[0] === PIECE;
