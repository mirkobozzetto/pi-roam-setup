// The tabs in the whole app, in a throwaway Pi with made-up projects and accounts: their order, the keys that walk,
// close and reopen, a drag, the board and a new window.
import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { callAnswer } from "@earendil-works/pi-roam/v1/testing";
import { SHOTS, type World, world } from "./world.ts";

let w: World;

afterEach(async () => {
	await w?.close();
});

const shot = (name: string) => w.browser.screenshot(join(SHOTS, `${name}.png`));
const TABS = "[data-session-tabs] [data-session-tab]";
const shows = (order: readonly string[]) =>
	w.browser.wait(
		`JSON.stringify([...document.querySelectorAll("${TABS}")].map((e) => e.textContent)) === ${JSON.stringify(JSON.stringify(order))}`,
	);
const current = (session: SessionId) =>
	w.browser.wait(`document.querySelector("${TABS}[aria-current]")?.dataset.sessionTab === ${JSON.stringify(session)}`);
const onPage = (selector: string, is = true) =>
	w.browser.wait(`(document.querySelector(${JSON.stringify(selector)}) !== null) === ${is}`);

/** DevTools' bits for a key's modifiers; `mod` is Cmd on a Mac and Ctrl elsewhere. */
const CTRL = 2;
const SHIFT = 8;
const MOD = process.platform === "darwin" ? 4 : CTRL;
const press = async (key: string, code: string, keyCode: number, modifiers: number) => {
	for (const type of ["rawKeyDown", "keyUp"])
		await w.browser.call("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode: keyCode, modifiers });
};
const close = () => press("w", "KeyW", 87, MOD);
const reopen = () => press("T", "KeyT", 84, MOD | SHIFT);
const right = () => press("ArrowRight", "ArrowRight", 39, MOD | SHIFT);
const left = () => press("ArrowLeft", "ArrowLeft", 37, MOD | SHIFT);
const down = () => press("ArrowDown", "ArrowDown", 40, MOD | SHIFT);
const enter = () => press("Enter", "Enter", 13, MOD | SHIFT);
/** The page shows `session`, and the sidebar its project's sessions, which the keys need. */
const ready = async (session: SessionId) => {
	await current(session);
	await onPage(`[data-coding-row="${session}"]`);
	await onPage("[data-message]");
	await quiet();
};
/** A press that should do nothing: what it would do shows well within this. */
const quiet = () => w.browser.evaluate("new Promise((done) => setTimeout(done, 700))");
const clean = () => {
	assert.deepEqual(w.browser.errors, []);
	assert.deepEqual(w.server.errors, []);
	assert.deepEqual(w.server.pageErrors, []);
};

/** The project "Garden" with four sessions made in this order, the main one last but one. */
async function garden() {
	const project = await w.project("Garden");
	const gate = await w.session(project, "gate", "anthropic");
	const fence = await w.session(project, "fence");
	const main = await w.session(project, "Garden main", "anthropic");
	const seeds = await w.session(project, "seeds", "openai");
	return { project, gate, fence, main, seeds };
}

it("puts the main session first, then the oldest, and walks through them", async () => {
	w = await world();
	const { gate, main, seeds } = await garden();
	await w.open(gate);
	await shows(["Garden main", "gate", "fence", "seeds"]);
	await current(gate);
	await left();
	await current(main);
	await left();
	await current(seeds);
	await right();
	await current(main);
	await onPage(`${TABS}[aria-current] [data-provider-mark=anthropic]`);
	clean();
});

it("closes the shown tab, whose session is archived, and reopens it", async () => {
	w = await world();
	const { gate, fence, main, seeds } = await garden();
	await w.open(gate);
	await shows(["Garden main", "gate", "fence", "seeds"]);
	await ready(gate);
	await close();
	await shows(["Garden main", "fence", "seeds"]);
	await current(fence);
	await w.archived(gate, true);
	await right();
	await ready(seeds);
	await close();
	// Nothing on its right: the one on its left.
	await current(fence);
	await shows(["Garden main", "fence"]);
	await left();
	await ready(main);
	await close();
	await quiet();
	await shows(["Garden main", "fence"]);
	await reopen();
	await current(seeds);
	await w.archived(seeds, false);
	await reopen();
	await current(gate);
	await shows(["Garden main", "gate", "fence", "seeds"]);
	await reopen();
	await quiet();
	await current(gate);
	clean();
});

it("moves a tab by dragging it, never before the main one, and keeps the order", async () => {
	w = await world();
	const { gate, fence, seeds } = await garden();
	await w.open(gate);
	await shows(["Garden main", "gate", "fence", "seeds"]);
	await w.dragBefore("tabs", seeds, gate);
	await shows(["Garden main", "seeds", "gate", "fence"]);
	await ready(gate);
	await w.dragBefore("sidebar", fence, gate, () => shot("sidebar"));
	await shows(["Garden main", "seeds", "fence", "gate"]);
	await w.browser.reload();
	await shows(["Garden main", "seeds", "fence", "gate"]);
	clean();
});

it("moves a project by dragging it, with all that is in it, and keeps the order", async () => {
	w = await world({ colorScheme: "dark" });
	const { project: home, gate } = await garden();
	const pear = await w.session(await w.project("Orchard"), "pear tree");
	const workshop = await w.project("Workshop");
	const bench = await w.session(workshop, "bench");
	const { browser } = w;
	const projects = (names: readonly string[]) =>
		browser.wait(
			`[...document.querySelectorAll("[data-coding-places] [data-coding-row]")].map((e) => e.textContent)
				.filter((name) => ["Garden", "Orchard", "Workshop", "Barn"].includes(name)).join() === "${names.join()}"`,
		);
	const link = (id: string) => `document.querySelector('[data-coding-row="${id}"]')`;
	const handle = (id: string) => browser.evaluate(`getComputedStyle(${link(id)}, "::before").content`);
	await w.open(gate);
	await projects(["Garden", "Orchard", "Workshop"]);
	assert.equal(await handle(workshop), '""', "a project has a handle");
	assert.notEqual(await handle(gate), '""', "a session has none");
	const { x, y } = (await browser.evaluate(
		`(({ x, y }) => ({ x, y }))(${link(workshop)}.getBoundingClientRect())`,
	)) as Record<"x" | "y", number>;
	await browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + 5, y: y + 5 });
	await w.dragBefore("sidebar", workshop, home, () => shot("projects-dark"));
	await projects(["Workshop", "Garden", "Orchard"]);
	await browser.reload();
	await projects(["Workshop", "Garden", "Orchard"]);
	// A new one comes last, whatever its name.
	const barn = await w.project("Barn");
	await projects(["Workshop", "Garden", "Orchard", "Barn"]);
	// The keys follow it.
	await ready(gate);
	await down();
	await ready(pear);
	await down();
	await browser.wait(`${link(barn)}.matches("[aria-current]")`);
	await down();
	await current(bench);
	clean();
});

it("drags a project by its handle, with the mouse itself", async () => {
	w = await world();
	const { gate } = await garden();
	const workshop = await w.project("Workshop");
	const { browser } = w;
	await w.open(gate);
	await onPage(`[data-coding-row="${workshop}"]`);
	const line = `document.querySelector('[data-coding-row="${workshop}"]').parentElement`;
	const { x, y } = (await browser.evaluate(`(({ x, y }) => ({ x, y }))(${line}.getBoundingClientRect())`)) as Record<
		"x" | "y",
		number
	>;
	const mouse = (type: string, at: number) =>
		browser.call("Input.dispatchMouseEvent", { type, x: at, y: y + 16, button: "left", buttons: 1, clickCount: 1 });
	await browser.evaluate(
		`addEventListener("dragstart", (event) => { window.pulled = event.target.dataset.codingRow; })`,
	);
	// The browser's own drag stops there: headless, nothing would carry it on.
	await browser.call("Input.setInterceptDrags", { enabled: true });
	await mouse("mousePressed", x + 6);
	for (const step of [10, 16, 24]) await mouse("mouseMoved", x + step);
	await browser.wait(`window.pulled === "${workshop}"`);
	await onPage("[data-dragged]");
	clean();
});

it("goes back to the session last shown in each project, and opens a new window on it", async () => {
	w = await world();
	const { gate } = await garden();
	const workshop = await w.project("Workshop");
	const bench = await w.session(workshop, "bench");
	await w.open(gate);
	await current(gate);
	await down();
	await current(bench);
	await down();
	await current(gate);
	await w.page.open("/");
	await current(gate);
	clean();
});

it("shows the conversation alone and brings the rest back", async () => {
	w = await world({ colorScheme: "dark" });
	const { browser } = w;
	const { project, gate } = await garden();
	const long = Array.from({ length: 30 }, (_, at) => `Step ${at + 1}. ${STEP}`).join("\n\n");
	await w.run(project, gate, {
		said: "How do I oil the gate?",
		script: [long],
		seen: "Step 30.",
		account: "anthropic",
	});
	await w.open(gate);
	await ready(gate);
	const sidebar = `document.querySelector("[data-coding-sidebar]").checkVisibility({ visibilityProperty: true })`;
	await browser.wait(sidebar);
	await browser.type("[data-message]", "And the hinges?");
	// Cmd+B, from the message field.
	const rail = `document.querySelector("[data-coding-rail]")?.checkVisibility()`;
	await press("b", "KeyB", 66, MOD);
	await browser.wait(`!${rail}`);
	await press("b", "KeyB", 66, MOD);
	await browser.wait(rail);
	await enter();
	await browser.wait(`!${sidebar}`);
	await browser.evaluate("document.fonts.ready.then(() => true)");
	await shot("full-view");
	await enter();
	await browser.wait(sidebar);
	assert.match(await browser.text("[data-message]"), /And the hinges\?/);
	clean();
});

/** The mark of a session's tab and of its row in the sidebar: its privacy's word, its icon and its logo. */
const marked = (session: SessionId, privacy: "private" | "public" | undefined, logo: string) =>
	w.browser.wait(`(() => {
		const tab = document.querySelector('[data-session-tab="${session}"]');
		const line = document.querySelector('[data-coding-row="${session}"]')?.parentElement;
		return [tab, line].every((each) =>
			each?.dataset.privacy === ${JSON.stringify(privacy)}
			&& each.querySelector("[data-provider-mark]")?.dataset.providerMark === "${logo}")
			&& line.querySelector("[data-sidebar-privacy]")?.dataset.sidebarPrivacy === ${JSON.stringify(privacy)}
			&& tab.querySelector("[data-session-mark=private],[data-session-mark=public]")?.dataset.sessionMark === ${JSON.stringify(privacy)};
	})()`);
/** Whether the sidebar's row of `project` has the chip in its folder's place. */
const chip = (project: string, is: boolean) =>
	w.browser.wait(
		`(document.querySelector('[data-coding-fold="${project}"]')?.querySelector("[data-local-project]") !== null) === ${is}`,
	);

it("marks a session on a local model by its own Private switch, with its model's logo", async () => {
	w = await world();
	const { project: clouds } = await garden();
	const project = await w.project("Greenhouse");
	const shared = await w.session(project, "tomatoes", "qwen");
	const closed = await w.session(project, "diary", "mistral");
	const labels = await w.session(project, "labels", "house");
	await w.setPrivate(closed, true);
	await w.open(shared);
	await ready(shared);
	await marked(shared, "public", "qwen");
	await marked(closed, "private", "mistral");
	await marked(labels, "public", "ai");
	await chip(project, true);
	await chip(clouds, false);
	await shot("local");
	await w.setPrivate(closed, false);
	await marked(closed, "public", "mistral");
	await w.setPrivate(shared, true);
	await marked(shared, "private", "qwen");
	// The logo follows the model; on another account there is no mark left, Private or not.
	await w.show(shared, "house");
	await marked(shared, "private", "ai");
	await w.show(shared, "anthropic");
	await marked(shared, undefined, "anthropic");
	await chip(project, false);
	await w.show(shared, "qwen");
	await chip(project, true);
	const cloud = await w.session(project, "accounts", "openai");
	await marked(cloud, undefined, "openai");
	await chip(project, false);
	clean();
});

const STEP =
	"Work along the grain with a soft cloth, wipe off what the wood has not taken after ten minutes, and let it dry in the shade before the next coat.";
const BOARD = `<!doctype html><style>
body{font:15px system-ui;margin:20px;display:grid;grid-template-columns:repeat(3,1fr);gap:14px;color:#222}
section{border:1px solid #ddd;border-radius:10px;padding:12px;min-height:420px}h2{font-size:15px;margin:0 0 12px}
p{background:#f3f3f1;border-radius:8px;margin:0 0 8px;padding:10px}</style>
<section><h2>To do</h2><p>Order the oil</p><p>Pick the seeds</p></section>
<section><h2>Doing</h2><p>Sand the gate</p></section><section><h2>Done</h2><p>Measure the gate</p></section>`;
const STAND = `The gate is sanded and measured, and two things are still open:

- **watering** runs the hose on the beds, about ten more minutes
- **paint** waits for the colour: the order goes out tonight`;
const ASK = `return await tools.pi__things__workspace__ask(${JSON.stringify({
	question: "Which colour for the garden gate?",
	choices: ["Green, as the fence", "Dark blue"],
	why: "The paint is ordered tonight.",
})});`;

/** Sessions in every state a tab shows, and a board. */
async function busy() {
	const { run } = w;
	const { project, gate, main } = await garden();
	const watering = await w.session(project, "watering");
	const paint = await w.session(project, "paint");
	const compost = await w.session(project, "compost", "xai");
	await run(project, main, { said: "Where do we stand?", script: [STAND], seen: "tonight", account: "anthropic" });
	await w.board(project, "Board", BOARD);
	await w.session(await w.project("Workshop"), "bench");
	await run(project, watering, {
		said: "Water the beds.",
		script: [callAnswer("codemode", { code: `return await tools.bash({ command: "sleep 600" });` })],
		seen: "sleep 600",
		account: "anthropic",
	});
	await run(project, paint, {
		said: "Paint the gate.",
		script: [callAnswer("codemode", { code: ASK }), "I asked you."],
		seen: "I asked you.",
		account: "anthropic",
	});
	await run(project, compost, {
		said: "How is the compost?",
		script: ["Warm and ready."],
		seen: "Warm and ready.",
		account: "xai",
	});
	return { project, gate, main, watering };
}

for (const colorScheme of ["light", "dark"] as const)
	it(`says what each session is doing, asks before closing one at work, and leaves a board as it is, ${colorScheme}`, async () => {
		w = await world({ colorScheme });
		const { browser } = w;
		const { main, watering } = await busy();
		await w.open(main);
		await shows(["Garden main", "gate", "fence", "seeds", "watering", "paint?", "compost"]);
		await onPage(`${TABS} [data-session-mark=asks]`);
		await onPage(`${TABS} [data-session-working]`);
		await browser.wait(`document.querySelectorAll("[data-sidebar-asks]").length === 1`);
		await browser.wait(`document.querySelectorAll("[data-sidebar-working]").length === 1`);
		// It alone: Pi's own mark at the row's end is hidden.
		await browser.wait(
			`document.querySelector('[data-coding-sidebar] [data-session-mark="working"]')?.checkVisibility() === false`,
		);
		// The ring is a circle around the middle of the logo, in the tab as in the sidebar.
		for (const at of ["[data-session-working]", "[data-sidebar-working]"]) {
			const [ring, logo] = [await browser.box(at), await browser.box(`${at} svg`)];
			assert.ok(Math.abs(ring.width - ring.height) < 0.5, `${at}: ${ring.width} by ${ring.height}`);
			assert.ok(Math.abs(ring.x + ring.width / 2 - logo.x - logo.width / 2) < 0.5, `${at}: beside its logo`);
		}
		// The ring alone: the dot is for a session that asks.
		await browser.wait(
			`["[data-session-working]", "[data-sidebar-working]:not([data-sidebar-asks])"].every((each) =>
				getComputedStyle(document.querySelector(each), "::after").content === "none")`,
		);
		await browser.wait(`document.body.textContent.includes("goes out tonight")`);
		await browser.wait(`document.querySelectorAll("${TABS} [data-provider-mark]").length === 6`);
		await shot(colorScheme);
		await browser.click("[data-board-tab]");
		await onPage("[data-board-tab][aria-current]");
		await quiet();
		await shot(`board-${colorScheme}`);
		await close();
		await current(main);
		await onPage("[data-board-tab]");
		await w.open(watering);
		await ready(watering);
		await close();
		await browser.wait(`document.body.textContent.includes("“watering” is still working")`);
		await browser.escape();
		await current(watering);
		await w.archived(watering, false);
		clean();
	});
