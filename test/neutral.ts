// Loaded before every page test: the page is in English and its owner is a made-up "Ann" on every machine, so the tests
// read the same words everywhere and no screenshot shows who took it. What waits is in a folder of the tests' own.

import { mkdtempSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import os from "node:os";
import { join } from "node:path";
import { Browser } from "@earendil-works/pi-roam/v1/testing";

process.env.PI_REQUESTS ??= mkdtempSync(join(os.tmpdir(), "requests-"));

const userInfo = os.userInfo.bind(os);
Object.assign(os, { userInfo: () => ({ ...userInfo(), username: "ann" }), hostname: () => "garden" });
syncBuiltinESMExports();

const start = Browser.start.bind(Browser);
Browser.start = async () => {
	const browser = await start();
	const userAgent = await browser.evaluate<string>("navigator.userAgent");
	await browser.call("Emulation.setUserAgentOverride", { userAgent, acceptLanguage: "en-US" });
	return browser;
};
