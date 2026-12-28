// Which open requests are a project's: apart from the page, so it can be tested alone.

import type { RequestView, WorkspaceId } from "@earendil-works/pi-roam/v1";

export type Asked = Pick<RequestView, "request" | "workspace" | "available" | "conversation">;

/**
 * Those of `newestFirst` (the Inbox's order) that `project`'s `sessions` ask, the oldest first. One no session asks (a
 * plugin's, a person's) goes by the place it is about.
 */
export function ofProject<Row extends Asked>(
	newestFirst: readonly Row[],
	project: WorkspaceId,
	sessions: ReadonlySet<WorkspaceId>,
): readonly Row[] {
	return newestFirst
		.filter(({ available, conversation, workspace }) => {
			const from = conversation?.session ?? workspace;
			return available && (sessions.has(from) || (conversation === undefined && from === project));
		})
		.reverse();
}
