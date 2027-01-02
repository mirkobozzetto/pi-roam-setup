// The picker in the whole app, by keyboard, in a throwaway Pi with a made-up home folder.
import assert from "node:assert/strict";
import { chmod, cp, mkdir, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { PHONE } from "@earendil-works/pi-roam/v1/testing";
import { type World, world } from "../../session-tabs/test/world.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const TABS = join(ROOT, "../session-tabs");
const SHOTS = join(process.env.SHOTS_DIR ?? tmpdir(), "project-picker");
const PICKER = "[data-project-picker]";
const SAYS = "[data-project-picker-says]";

let w: World;

afterEach(async () => {
	await chmod(join(w.server.home, "locked"), 0o700).catch(() => {});
	await w.close();
});

async function start(options: Parameters<typeof world>[0] = {}) {
	w = await world({ plugins: [TABS, ROOT], ...options });
	const folders = ["code/garden/seeds", "code/garden-gate", "code/web-shop", "code/notes", "documents", "locked"];
	for (const folder of folders) await mkdir(join(w.server.home, folder), { recursive: true });
	await symlink(join(w.server.home, "code/garden"), join(w.server.home, "plot"));
	const main = await w.session(await w.project("Pond"), "Pond main", "anthropic");
	await w.open(main);
	await holds(`document.querySelector("[data-message]") !== null`);
	return main;
}

const holds = (expression: string) => w.browser.wait(expression);
const MOD = process.platform === "darwin" ? 4 : 2;
const CODES: Record<string, readonly [string, number]> = {
	p: ["KeyP", 80],
	d: ["KeyD", 68],
	Enter: ["Enter", 13],
	Tab: ["Tab", 9],
	Escape: ["Escape", 27],
	ArrowDown: ["ArrowDown", 40],
};
const press = async (key: string, modifiers = 0) => {
	const [code, windowsVirtualKeyCode] = CODES[key]!;
	for (const type of ["rawKeyDown", "keyUp"])
		await w.browser.call("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode, modifiers });
};
const type = (text: string) => w.browser.call("Input.insertText", { text });
const clear = async () => {
	await w.browser.evaluate(`document.querySelector("${PICKER} input").select()`);
	await type("");
	await w.browser.call("Input.dispatchKeyEvent", {
		type: "rawKeyDown",
		key: "Backspace",
		code: "Backspace",
		windowsVirtualKeyCode: 8,
	});
};
const openPicker = async () => {
	await press("p", MOD);
	await holds(`document.activeElement?.closest("${PICKER}") !== null`);
};
const closed = () => holds(`document.querySelector("${PICKER}") === null`);
const lists = (folders: readonly string[]) =>
	holds(
		`JSON.stringify([...document.querySelectorAll("${PICKER} [data-folder]")].map((e) => e.dataset.folder)) === ${JSON.stringify(JSON.stringify(folders))}`,
	);
const marked = (folder: string) =>
	holds(`document.querySelector("${PICKER} [data-highlighted]")?.dataset.folder === ${JSON.stringify(folder)}`);
const says = (words: string) => holds(`document.querySelector("${SAYS}")?.textContent === ${JSON.stringify(words)}`);
/** The session shown, its message field ready to type in. */
const writes = (session: string) =>
	holds(`document.querySelector("[data-session-tab][aria-current]")?.textContent.startsWith(${JSON.stringify(session)})
		&& document.activeElement?.closest("[data-message], [data-composer]") !== null`);
/** The sidebar's places named `name`. */
const projects = (name: string) =>
	w.browser.evaluate<number>(
		`[...document.querySelectorAll("[data-coding-row]")].filter((e) => e.textContent.trim() === ${JSON.stringify(name)}).length`,
	);
const settle = (ms = 600) => w.browser.evaluate(`new Promise((done) => setTimeout(done, ${ms}))`);
const shot = async (name: string) => {
	await settle();
	await w.browser.screenshot(join(SHOTS, `${name}.png`));
};
const clean = () => {
	assert.deepEqual(w.browser.errors, []);
	assert.deepEqual(w.server.errors, []);
	assert.deepEqual(w.server.pageErrors, []);
};

it("opens a folder as a project by keyboard, a message sent, and leads back to it, through a link too", async () => {
	await start();
	await openPicker();
	// Enter at once, before any answer: it waits for the letters' own.
	await type("grdn");
	await press("Enter");
	await closed();
	await writes("garden main");
	await holds(`[...document.querySelectorAll("[data-coding-row]")].some((e) => e.textContent.trim() === "garden")`);
	await type("Water the seeds.");
	await press("Enter");
	await holds(`document.querySelector("[data-transcript-user]")?.textContent.includes("Water the seeds.") === true`);
	await shot("opened");

	for (const text of ["garden", "~/plot", "~/code/garden/seeds/.."]) {
		await openPicker();
		await type(text);
		await press("Enter");
		await closed();
		await writes("garden main");
	}
	await settle();
	assert.equal(await projects("garden"), 1);
	assert.equal(await w.browser.evaluate(`document.querySelectorAll("[data-session-tab]").length`), 1);

	// From another project, and its own main session again.
	await openPicker();
	await type("shop");
	await press("Enter");
	await writes("web-shop main");
	await openPicker();
	await marked("~/code/web-shop");
	await press("ArrowDown");
	await marked("~/code/garden");
	await press("Enter");
	await writes("garden main");
	assert.equal(await projects("garden"), 1);
});

it("walks by arrows, goes into folders, keeps favourites and closes", async () => {
	await start();
	await openPicker();
	await type("~/co");
	await lists(["~/code"]);
	await press("Tab");
	await lists(["~/code", "~/code/garden", "~/code/garden-gate", "~/code/notes", "~/code/web-shop"]);
	await marked("~/code");
	await press("Tab");
	await lists(["~/code/garden", "~/code/garden/seeds"]);
	await clear();
	await type("gate");
	await lists(["~/code/garden-gate"]);
	await press("d", MOD);
	await holds(`document.querySelector("${PICKER} [aria-pressed=true]") !== null`);
	await press("Escape");
	await closed();
	await holds(`document.activeElement?.closest("[data-message], [data-composer]") !== null`);
	await openPicker();
	await marked("~/code/garden-gate");
	await holds(`document.querySelector("${PICKER}").textContent.includes("Favourites")`);
	await shot("light");
	await w.browser.colorScheme("dark");
	await shot("dark");
	await press("p", MOD);
	await closed();
	clean();
});

it("says why a folder can't be opened, and makes nothing", async () => {
	await start();
	await chmod(join(w.server.home, "locked"), 0);
	const before = await w.browser.evaluate<number>(`document.querySelectorAll("[data-coding-row]").length`);
	await openPicker();
	await type("locked");
	await lists(["~/locked"]);
	await press("Enter");
	await says("Pi can't read ~/locked.");
	await shot("closed");
	await clear();
	await type("notes");
	await lists(["~/code/notes"]);
	await rm(join(w.server.home, "code/notes"), { recursive: true });
	await press("Enter");
	await says("~/code/notes isn't there any more.");
	await clear();
	await type("~/nowhere/");
	await says("~/nowhere/ isn't there any more.");
	await press("Enter");
	await settle();
	assert.equal(await w.browser.evaluate(`document.querySelectorAll("[data-coding-row]").length`), before);
	clean();
});

it("goes when switched off, and comes back", async () => {
	// Put where a person's plugins are: one under test can't be switched off.
	await start({ plugins: [TABS] });
	await cp(ROOT, join(w.server.userRoot, "project-picker"), {
		recursive: true,
		filter: (path) => !/\/(test|docs)$/.test(path),
	});
	await w.server.apply(context);
	await holds(`document.querySelector("[data-message]") !== null`);
	await settle();
	const turn = async (on: boolean) => {
		const { value: runtime } = await w.server.host.registry(ServerRuntime, context);
		const request = { plugins: ["mirko.project-picker"], on };
		const answer = await runtime.plugins.change({ kind: "switch", request }, context);
		assert.notEqual(answer.kind, "refused", JSON.stringify(answer));
	};
	await openPicker();
	await turn(false);
	await closed();
	await press("p", MOD);
	await settle();
	await closed();
	await turn(true);
	await holds(`document.querySelector("[data-message]") !== null`);
	await settle();
	await openPicker();
	await type("garden");
	await marked("~/code/garden");
	clean();
});

it("fits a phone, dark", async () => {
	await start({ viewport: PHONE, colorScheme: "dark" });
	await openPicker();
	await type("garden");
	await marked("~/code/garden");
	await shot("phone-dark");
	assert.equal(await w.browser.evaluate("document.documentElement.scrollWidth"), PHONE.width);
	clean();
});
