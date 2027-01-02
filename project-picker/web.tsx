// The command and its key, for the owner of this Pi, and the picker while it is open (`picker.tsx`).

import { defineFacet, Translations, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	type Command,
	command,
	FolderOpenIcon,
	pageHold,
	useCommand,
	useHeld,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { useRef } from "react";
import { messages } from "./messages.ts";
import { Folders } from "./own.ts";
import { FavoriteKey, type Made, Picker } from "./picker.tsx";
import { projectPickerPlugin } from "./plugin.ts";

const OpenFolder: Command = {
	id: projectPickerPlugin.id("open"),
	title: messages.message("open"),
	icon: FolderOpenIcon,
	keys: ["mod+p"],
	priority: 1,
};

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	command(self, OpenFolder);
	command(self, FavoriteKey);
	pageHold(self, PickerHold);
});

const HOME = ["home"] as const;
const PICKER = "picker";

function PickerHold() {
	const folders = useHeld(Folders, {}, HOME);
	const sheet = useSheet();
	const made = useRef<Made>(new Map<WorkspaceId, WorkspaceId | undefined>());
	// Anyone but the owner is refused the folders, and so has no such command.
	const toggle = () => (sheet.isOpen(PICKER) ? sheet.close() : sheet.open(PICKER));
	useCommand(OpenFolder, folders.kind === "ready" ? toggle : undefined);
	if (folders.kind !== "ready" || !sheet.isOpen(PICKER)) return null;
	return <Picker close={sheet.close} folders={folders.held.plain} home={folders.held.data.home} made={made.current} />;
}
