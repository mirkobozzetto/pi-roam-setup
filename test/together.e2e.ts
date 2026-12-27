// The five plugins in one throwaway Pi, as the repository installs them: each shows, and each goes alone.
import assert from "node:assert/strict";
import { cp } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { callAnswer, DESKTOP, type Viewport } from "@earendil-works/pi-roam/v1/testing";
import { png } from "../chat-images/test/png.ts";
import { type World, world } from "../session-tabs/test/world.ts";

/** What shows of each plugin, once a question waits out of sight below a picture. */
const SHOWS = {
	"session-tabs": "[data-session-tabs]",
	"chat-images": '[data-transcript-user] [data-chat-image="loaded"]',
	"free-answer": "[data-free-answer]",
	"account-switch": "[data-account-switch]",
	"pinned-requests": "[data-pinned-request]",
} as const;
type Name = keyof typeof SHOWS;
const NAMES = Object.keys(SHOWS) as Name[];
const REPOSITORY = fileURLToPath(new URL("../", import.meta.url));
const SHOTS = join(process.env.SHOTS_DIR ?? "", "together");

const ASK = `await tools.pi__things__workspace__ask(${JSON.stringify({
	question: "Which colour for the garden gate?",
	choices: ["Green, as the fence", "Dark blue"],
	why: "The paint is ordered tonight.",
})});`;
/** Long enough to leave the question out of sight. */
const ANSWER = [
	"The wood is sound, so the gate needs no new boards. Here is the plan:",
	"1. Sand it along the grain, the old varnish first.\n2. Fill the two cracks near the latch, and let them dry overnight.\n3. Take the hinges off, clean them and oil them.\n4. Two coats of paint, a day apart.\n5. Put the hinges back once the second coat is hard.",
	"The colour is still yours to choose. The paint is ordered tonight, with the brushes and the oil for the hinges.",
	"I also looked at the fence: it holds, and one post near the pond leans a little.",
	"It can wait until spring, or go with the gate if you want the ground dug only once.",
].join("\n\n");

let w: World;

afterEach(async () => {
	await w?.close();
});

const shown = (name: Name, is = true) =>
	w.browser.wait(`(document.querySelector(${JSON.stringify(SHOWS[name])}) !== null) === ${is}`);

async function open(colorScheme: "light" | "dark", viewport: Viewport = DESKTOP) {
	w = await world({ colorScheme, viewport, plugins: [] });
	for (const name of NAMES)
		await cp(join(REPOSITORY, name), join(w.server.userRoot, name), {
			recursive: true,
			filter: (path) => !/\/(test|docs)$/.test(path),
		});
	await w.server.apply(context);
	const garden = await w.project("Garden");
	const main = await w.session(garden, "Garden main", "anthropic");
	const gate = await w.session(garden, "gate", "anthropic");
	await w.session(garden, "seeds", "openai");
	await w.session(garden, "compost", "xai");
	await w.board(garden, "Board", "<!doctype html><title>Board</title>");
	await w.run(garden, gate, {
		said: "Paint the garden gate, please.",
		script: [callAnswer("codemode", { code: ASK }), "I need the colour to order the paint.", ANSWER],
		seen: "I need the colour",
	});
	const { browser } = w;
	await w.open(gate);
	await browser.wait("document.querySelector('[data-coding-answer]') !== null");
	await browser.evaluate(`(() => {
		const data = new DataTransfer();
		const bytes = Uint8Array.from(atob("${png(1440, 900, [60, 140, 90]).toString("base64")}"), (c) => c.charCodeAt(0));
		data.items.add(new File([bytes], "gate.png", { type: "image/png" }));
		document.querySelector("[data-message]").dispatchEvent(
			new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
	})()`);
	await browser.wait("document.querySelector('[data-message] [data-chat-image=written]') !== null");
	await browser.call("Input.insertText", { text: "This is how it looks today." });
	await browser.enter();
	await browser.wait(`document.body.textContent.includes("ground dug only once")`);
	await browser.wait("document.querySelector('[data-transcript-working]') === null");
	await w.show(gate, "anthropic");
	for (const name of NAMES) await shown(name);
	return main;
}

const clean = () => {
	assert.deepEqual(w.browser.errors, []);
	assert.deepEqual(w.server.errors, []);
	assert.deepEqual(w.server.pageErrors, []);
};

it("each plugin goes alone and comes back, and the others stay", async () => {
	// Low enough that the question is out of sight without the picture too.
	await open("light", { ...DESKTOP, height: 640 });
	const turn = async (name: Name, on: boolean) => {
		const { value: runtime } = await w.server.host.registry(ServerRuntime, context);
		const request = { plugins: [`mirko.${name}`], on };
		const answer = await runtime.plugins.change({ kind: "switch", request }, context);
		assert.notEqual(answer.kind, "refused", JSON.stringify(answer));
	};
	for (const name of NAMES) {
		await turn(name, false);
		await shown(name, false);
		for (const other of NAMES) if (other !== name) await shown(other);
		await turn(name, true);
		await shown(name);
	}
	clean();
});

for (const colorScheme of ["light", "dark"] as const)
	it(`shows all five at once, ${colorScheme}`, async () => {
		await open(colorScheme);
		await w.browser.evaluate("new Promise((done) => setTimeout(done, 800))");
		await w.browser.screenshot(join(SHOTS, `${colorScheme}.png`));
		clean();
	});
