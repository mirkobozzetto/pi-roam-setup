// The projects as the picker needs them: which there are, which session a return to one leads to, and a new one made.
// A project is made with the rights of the person on the page, as Pi's own New project does.

import {
	type Context,
	nul,
	PI_WORKSPACE,
	type RolePlaceRow,
	union,
	Workspace,
	WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { plugin, type useHost } from "@earendil-works/pi-roam/v1/web";

type PageHost = ReturnType<typeof useHost>;

/**
 * The session last shown in a project, which session-tabs keeps and goes back to (places.ts there); each plugin is
 * bundled apart, so both write it down. Empty where that plugin is not installed.
 */
export const LastSession = plugin("mirko.session-tabs").pageSlot<WorkspaceId | null>("last-session", {
	initial: null,
	stored: { version: 1, schema: union([WorkspaceId, nul()]) },
});

/** The projects, the outermost and oldest first: the one a folder leads to, should several start there. */
export const projectsIn = (rows: readonly RolePlaceRow[]): readonly WorkspaceId[] =>
	rows
		.filter((row) => row.kind === Project.name)
		.sort((a, b) => a.path.length - b.path.length || (a.workspace < b.workspace ? -1 : 1))
		.map((row) => row.workspace);

/** The session a return to `project` opens: the `last` one shown, else its main one, else the oldest. */
export function returnTo(
	rows: readonly RolePlaceRow[],
	project: WorkspaceId,
	last: WorkspaceId | null,
): WorkspaceId | undefined {
	const sessions = rows
		.filter((row) => row.kind === SessionWorkspace.name && row.path.at(-2)?.workspace === project)
		.sort((a, b) => (a.workspace < b.workspace ? -1 : 1));
	const main = ({ name }: RolePlaceRow) => /\b(?:main|principal)\s*$/i.test(name);
	return (sessions.find((each) => each.workspace === last) ?? sessions.find(main) ?? sessions[0])?.workspace;
}

/** Makes a project that starts in `folder`; `undefined` where the person may not. */
export const makeProject = (host: PageHost, name: string, folder: string, context: Context) =>
	make(host, PI_WORKSPACE, { kind: Project.name, name, input: { folder } }, context);

/** Makes a session in `project`, on the model and in the folder its project starts with. */
export const makeSession = (host: PageHost, project: WorkspaceId, name: string, context: Context) =>
	make(host, project, { kind: SessionWorkspace.name, name, input: {} }, context);

async function make(
	host: PageHost,
	workspace: WorkspaceId,
	made: { readonly kind: typeof Project.name; readonly name: string; readonly input: unknown },
	context: Context,
): Promise<WorkspaceId | undefined> {
	const place = await host.get(Workspace, { workspace }, context);
	try {
		return (await withTicks(place, "make")?.makeWorkspace(made, context))?.workspace;
	} finally {
		place.release();
	}
}
