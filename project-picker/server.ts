// The server's part: the folders of Pi's own machine, and which project starts in one. It makes nothing: the page does,
// as the person on it.

import { type Ctx, defineFacet, type PiRoamPrincipal, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { admitOwner, OneThing, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { FolderIndex, isSameFolder, placeFolder } from "./folders.ts";
import { Folders } from "./own.ts";

export default defineFacet((host) => {
	host.serve(
		Folders,
		(_params, _principal, _admitted, self) => {
			const home: string = self.registry(ServerRuntime).value.home;
			const index = new FolderIndex(home);
			return {
				home: self.derive([self.writable(home)], ([now]) => now),
				find: ({ text, also }) => index.find(text, also),
				place: async ({ path, projects }, ctx) => {
					const placed = await placeFolder(path);
					if ("problem" in placed) return { kind: "problem", problem: placed.problem };
					const { folder } = placed;
					return { kind: "folder", folder, project: await projectIn(folder, projects, ctx) };
				},
			};
		},
		{ admit: admitOwner },
	);
});

/** The first of `projects` whose sessions start in `folder` of this machine. */
async function projectIn(
	folder: string,
	projects: readonly WorkspaceId[],
	ctx: Ctx<PiRoamPrincipal>,
): Promise<WorkspaceId | null> {
	const device = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
	for (const project of projects) {
		const { location } = await nearestDefaults(project, ctx);
		if (location?.kind !== "folder" || location.location.machine !== device) continue;
		if (await isSameFolder(location.location.folder, folder)) return project;
	}
	return null;
}
