// The two keys in the whole app, pressed as a person does: through the pages, then in a message being written.
import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { type World, world } from "../../session-tabs/test/world.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const TABS = fileURLToPath(new URL("../../session-tabs/", import.meta.url));
let w: World;

afterEach(async () => {
	await w?.close();
});

const CMD = 4;
const SHIFT = 8;
/** An arrow with Cmd. `commands`: what macOS makes of it in a text field, which a key from DevTools has to say itself. */
const arrow = async (way: "Left" | "Right", modifiers = CMD) => {
	const key = { key: `Arrow${way}`, code: `Arrow${way}`, windowsVirtualKeyCode: way === "Left" ? 37 : 39, modifiers };
	const commands = modifiers === CMD ? [`MoveTo${way}EndOfLine`] : [];
	await w.browser.call("Input.dispatchKeyEvent", { type: "rawKeyDown", ...key, commands });
	await w.browser.call("Input.dispatchKeyEvent", { type: "keyUp", ...key });
};
const shows = (session: SessionId) =>
	w.browser.wait(`location.pathname.includes("${session}") && document.querySelector("[data-message]") !== null`);
/** A key that should not change the page: a change would show well within this. */
const stays = async (session: SessionId) => {
	await w.browser.evaluate("new Promise((done) => setTimeout(done, 700))");
	await shows(session);
};
const message = () => w.browser.evaluate<string>(`document.querySelector("[data-message]").textContent`);

it("goes back and forward, but moves the caret in a message being written", {
	skip: process.platform !== "darwin" && "the keys are a Mac's",
}, async () => {
	w = await world({ plugins: [ROOT, TABS] });
	const { browser } = w;
	const project = await w.project("Garden");
	const gate = await w.session(project, "gate");
	const fence = await w.session(project, "fence");
	await w.open(gate);
	await shows(gate);
	await browser.click(`[data-session-tab="${fence}"]`);
	await shows(fence);

	// Outside the field.
	await browser.evaluate("document.activeElement.blur()");
	await arrow("Left");
	await shows(gate);
	await arrow("Right");
	await shows(fence);

	// In the empty message.
	await browser.click("[data-message]");
	await arrow("Left");
	await shows(gate);
	await browser.click("[data-message]");
	await arrow("Right");
	await shows(fence);

	// In a message: the start of the line, then its end.
	await browser.type("[data-message]", "oil the gate");
	await arrow("Left");
	await browser.call("Input.insertText", { text: "Please " });
	await arrow("Right");
	await browser.call("Input.insertText", { text: " today" });
	await browser.wait(`document.querySelector("[data-message]").textContent.includes("today")`);
	assert.equal(await message(), "Please oil the gate today");
	await stays(fence);

	// With Shift the sessions' keys are as before.
	await arrow("Left", CMD | SHIFT);
	await shows(gate);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(w.server.errors, []);
	assert.deepEqual(w.server.pageErrors, []);
});
