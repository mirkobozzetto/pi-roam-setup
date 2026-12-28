import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { type World, world } from "../../session-tabs/test/world.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const TABS = fileURLToPath(new URL("../../session-tabs/", import.meta.url));
let w: World;

afterEach(async () => {
	await w?.close();
});

const APPLE = process.platform === "darwin";
const [ALT, CTRL, META, SHIFT] = [1, 2, 4, 8];
/** Elsewhere a terminal keeps Ctrl+W and the like, which are characters there: the keys are a Mac's. */
const mac = { skip: !APPLE && "the keys are a Mac's" };
const MOD = META;
/** A real key, to whatever has the focus, a frame included. */
async function press(key: string, code: string, windowsVirtualKeyCode: number, modifiers = 0) {
	const event = { key, code, windowsVirtualKeyCode, modifiers };
	await w.browser.call("Input.dispatchKeyEvent", { type: "rawKeyDown", ...event });
	await w.browser.call("Input.dispatchKeyEvent", { type: "keyUp", ...event });
	await w.browser.evaluate("new Promise((done) => setTimeout(done, 120))");
}
const zoom = async () => {
	await press(" ", "Space", 32, CTRL);
	await press("z", "KeyZ", 90);
};
const focused = `document.querySelector("[data-pane-group][data-focused] [data-pane-body]")?.dataset.pane`;
const onChat = (is = true) => w.browser.wait(`(${focused} === "transcript") === ${is}`);
const zoomed = (is = true) =>
	w.browser.wait(`(document.querySelector("[data-pane-group][data-zoomed]") !== null) === ${is}`);
const groups = (many: number) =>
	w.browser.wait(`[...document.querySelectorAll("[data-pane-group]")].length === ${many}`);

async function start() {
	w = await world({ plugins: [TABS, ROOT], colorScheme: "dark" });
	const project = await w.project("Garden");
	const gate = await w.session(project, "gate");
	await w.open(gate);
	await w.browser.wait(`document.querySelector("[data-message]") !== null`);
	return { project, gate };
}

it("goes to the terminal below the chat, zooms it, and closes it alone", mac, async () => {
	const { gate } = await start();
	const { browser } = w;
	await browser.click("[data-message]");
	await press(" ", "Space", 32, CTRL);
	await press("a", "KeyA", 65);
	await groups(2);
	await browser.wait(`document.activeElement.matches("textarea")`);
	await onChat(false);
	const line = await browser.evaluate<string>(
		`getComputedStyle(document.querySelector("[data-pane-group][data-focused]"), "::after").borderTopWidth`,
	);
	assert.equal(line, "1px");
	await browser.screenshot(join(process.env.SHOTS_DIR ?? "/tmp", "zones", "terminal.png"));
	await zoom();
	await zoomed();
	await browser.wait(`document.activeElement.matches("textarea")`);
	await zoom();
	await zoomed(false);
	await press("ArrowUp", "ArrowUp", 38, MOD | ALT);
	await onChat();
	await press("ArrowDown", "ArrowDown", 40, MOD | ALT);
	await onChat(false);
	await press("w", "KeyW", 87, MOD);
	await groups(1);
	await browser.wait(`document.querySelector('[data-session-tab="${gate}"][aria-current]') !== null`);
	// On the chat the same key closes the session's tab, as before.
	await press("w", "KeyW", 87, MOD);
	await w.archived(gate, true);
	assert.deepEqual(browser.errors, []);
});

it("hears the same keys from a widget, which keeps the focus", mac, async () => {
	const { gate } = await start();
	const { browser } = w;
	const { thing } = await w.board(gate, "Seeds", "<!doctype html><title>Seeds</title><input autofocus><p>Seeds");
	await w.page.open(`/at/w/${gate}/-/~thing/${thing}`);
	await groups(2);
	await browser.wait(`document.querySelector("[data-pane-body] iframe") !== null`);
	await browser.click("[data-message]");
	await onChat();
	await browser.click("[data-pane-body] iframe");
	await onChat(false);
	const inWidget = () => browser.wait(`document.activeElement.tagName === "IFRAME"`);
	await inWidget();
	await browser.screenshot(join(process.env.SHOTS_DIR ?? "/tmp", "zones", "widget.png"));
	await zoom();
	await zoomed();
	await inWidget();
	await zoom();
	await zoomed(false);
	await inWidget();
	await press("ArrowLeft", "ArrowLeft", 37, META | ALT);
	await onChat();
	await press("ArrowRight", "ArrowRight", 39, MOD | ALT);
	await onChat(false);
	await browser.click("[data-pane-body] iframe");
	await inWidget();
	await press("w", "KeyW", 87, META);
	await groups(1);
	await browser.wait(`document.querySelector('[data-session-tab="${gate}"][aria-current]') !== null`);
	assert.deepEqual(browser.errors, []);
});

it("walks through the tabs of a pane, from a terminal and from a widget", mac, async () => {
	const { gate } = await start();
	const { browser } = w;
	const tab = (back = false) => press("Tab", "Tab", 9, CTRL | (back ? SHIFT : 0));
	// The terminal moved up into the chat's pane: two tabs there.
	await browser.click("[data-message]");
	await press(" ", "Space", 32, CTRL);
	await press("a", "KeyA", 65);
	await groups(2);
	await browser.wait(`document.activeElement.matches("textarea")`);
	await press(";", "Semicolon", 186, MOD);
	await press("ArrowUp", "ArrowUp", 38, SHIFT);
	await groups(1);
	await onChat(false);
	await browser.click("[data-pane-body] textarea");
	await tab();
	await onChat();
	await tab(true);
	await onChat(false);
	await tab();
	await onChat();
	await browser.click("[data-message]");
	// A widget opened as one more tab of that pane.
	const { thing } = await w.board(gate, "Seeds", "<!doctype html><title>Seeds</title><p>Seeds");
	await w.page.open(`/at/w/${gate}/-/~thing/${thing}`);
	await browser.wait(`document.querySelector("[data-pane-body] iframe") !== null`);
	await browser.click("[data-pane-body] iframe");
	await browser.wait(`document.activeElement.tagName === "IFRAME"`);
	await tab(true);
	await browser.wait(`document.querySelector("[data-pane-body] iframe")?.checkVisibility() !== true`);
	await tab();
	await browser.wait(`document.querySelector("[data-pane-body] iframe")?.checkVisibility() === true`);
	assert.deepEqual(browser.errors, []);
});
