// What the plugin's server gives the page: folders found for a typed text, and one looked at before it is opened.

import {
	arr,
	bool,
	lit,
	method,
	nul,
	obj,
	oneOf,
	Server,
	type Static,
	str,
	union,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { projectPickerPlugin } from "./plugin.ts";

const Path = str({ max: 4096 });

/** Why a folder can't be had: not there, not readable by Pi, or a file. */
const Problem = oneOf("gone", "closed", "file");
export type Problem = Static<typeof Problem>;

/** `looking`: the disk is still being read, so the same question may find more in a moment. */
export const Found = obj({ folders: arr(Path), looking: bool(), problem: union([nul(), Problem]) });
export type Found = Static<typeof Found>;

/** A folder by its real path, and which of the projects asked about starts there. */
export const Placed = union([
	obj({ kind: lit("folder"), folder: Path, project: union([nul(), WorkspaceId]) }),
	obj({ kind: lit("problem"), problem: Problem }),
]);

/** The folders of the machine Pi runs on. Owners only. */
export const Folders = projectPickerPlugin.remote("folders", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { home: Path },
	methods: {
		/** `also`: folders to search too, wherever they are. */
		find: method(obj({ text: Path, also: arr(Path) }), Found),
		place: method(obj({ path: Path, projects: arr(WorkspaceId) }), Placed),
	},
});
