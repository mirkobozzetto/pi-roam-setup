import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { PageHeadScripts } from "@earendil-works/pi-roam/v1/server";
import { HEAD_SCRIPT } from "./head.ts";
import { scrollKeeperPlugin } from "./plugin.ts";

export default defineFacet((host) => {
	contribute(host, scrollKeeperPlugin.id("head"), (self) => {
		self.contribute(PageHeadScripts, { source: HEAD_SCRIPT, when: "always" });
	});
});
