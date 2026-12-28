// The pinned request in the whole app, in a throwaway Pi, beside Free answer and Session tabs: a real agent asks, the
// page scrolls and answers.
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { ask, BESIDE, CHOICES, QUESTION, ROOT, SHOTS, type World, world } from "./world.ts";

let w: World;

afterEach(async () => {
	await w?.close();
});

const shot = (name: string) => w.browser.screenshot(join(SHOTS, `${name}.png`));
const PIN = "[data-pinned-request]";
const THREAD = "[data-transcript-scroller]";
const there = (selector: string, is = true) =>
	w.browser.wait(`(document.querySelector(${JSON.stringify(selector)}) !== null) === ${is}`);
const text = (selector: string, words: string) =>
	w.browser.wait(
		`document.querySelector(${JSON.stringify(selector)})?.textContent.includes(${JSON.stringify(words)})`,
	);
const value = (selector: string, words: string) =>
	w.browser.wait(`document.querySelector(${JSON.stringify(selector)})?.value === ${JSON.stringify(words)}`);
/** Scrolls the conversation by wheel until `until` holds. */
const scroll = async (by: number, until: string) => {
	for (let step = 0; step < 60; step++) {
		if (await w.browser.evaluate<boolean>(`Boolean(${until})`)) return;
		await w.browser.call("Input.dispatchMouseEvent", {
			type: "mouseWheel",
			x: 200 + 500 * Number(!phone()),
			y: 250,
			deltaX: 0,
			deltaY: by,
		});
		await w.browser.evaluate("new Promise((done) => setTimeout(done, 60))");
	}
	assert.fail(`never: ${until}`);
};
let narrow = false;
const phone = () => narrow;
const fits = async (height: number) => {
	const box = await w.browser.box(PIN);
	assert.ok(box.height <= height / (phone() ? 3 : 2), `${box.height} of ${height}`);
};
const clean = () => {
	assert.deepEqual(w.browser.errors, []);
	assert.deepEqual(w.server.errors, []);
	assert.deepEqual(w.server.pageErrors, []);
};

it("pins a question out of sight, shares what is typed, and goes once answered", async () => {
	narrow = false;
	w = await world();
	const { browser } = w;
	await w.asked();
	await there(PIN);
	await text(PIN, QUESTION);
	await there(`${PIN}[data-unfolded]`);
	const inMessage = await browser.evaluate(`document.activeElement.closest("[data-composer]") !== null`);
	assert.ok(inMessage, "the cursor stays in the message");
	await fits(DESKTOP.height);
	await shot("open-light");
	await browser.colorScheme("dark");
	// The colours fade in.
	await browser.evaluate("new Promise((done) => setTimeout(done, 700))");
	await shot("open-dark");
	await browser.colorScheme("light");
	// Hidden down to a line, the conversation where it was, and back.
	await browser.click("[data-pinned-fold]");
	await there(`${PIN}[data-unfolded]`, false);
	await text(PIN, QUESTION);
	await text("[data-pinned-count]", "1");
	assert.ok((await browser.box(PIN)).height < 60, "one line");
	await browser.click("[data-pinned-fold]");
	await browser.wait(`document.activeElement.matches("${PIN} [role=radio]")`);
	await fits(DESKTOP.height);
	await browser.type(`${PIN} textarea`, "Raw wood");
	await shot("unfolded-light");
	// To its own card: no second one, and the words are there.
	await scroll(-500, `document.querySelector("${PIN}") === null`);
	await value(`${THREAD} [data-free-answer] textarea`, "Raw wood");
	await shot("in-sight-light");
	await browser.type(`${THREAD} [data-free-answer] textarea`, ", oiled");
	const typed = await browser.evaluate<string>(
		`document.querySelector("${THREAD} [data-free-answer] textarea").value`,
	);
	await scroll(500, `document.querySelector("${PIN}") !== null`);
	await value(`${PIN} textarea`, typed);
	await browser.click(`${PIN} button[type=submit]`);
	await there(PIN, false);
	assert.deepEqual(await w.told(), { status: "resolved", text: typed });
	clean();
});

it("walks through several, leads back to each card, and drops one withdrawn", async () => {
	narrow = false;
	w = await world({
		asks: `${ask("Where is the key?")}${ask(QUESTION, CHOICES)}const { request } = await tools.pi__things__workspace__ask({ question: "Withdrawn?", why: "No more" }).then((made) => made);
await tools.pi__things__workspace__ask_elevation({ workspace: place, why: "To tidy the project." });
await tools.pi__things__workspace__withdraw({ request });`,
		last: "To tidy the project.",
	});
	const { browser } = w;
	await w.asked();
	const row = (words: string) =>
		`[...document.querySelectorAll("${PIN} [data-pinned-row]")].find((e) => e.textContent.includes(${JSON.stringify(words)}))`;
	const press = async (words: string) => {
		await browser.wait(`${row(words)} !== undefined`);
		await browser.evaluate(`${row(words)}.click()`);
		await browser.wait(`${row(words)}.getAttribute("aria-expanded") === "true"`);
	};
	const rows = (many: number) =>
		browser.wait(`document.querySelectorAll("${PIN} [data-pinned-row]").length === ${many}`);
	await rows(3);
	await text("[data-pinned-fold]", "3 waiting");
	await browser.type(`${PIN} textarea`, "Under the pot");
	// One at a time; none, folded by its own line.
	await press(QUESTION);
	await browser.wait(`document.querySelectorAll('${PIN} [data-pinned-row][aria-expanded="true"]').length === 1`);
	await fits(DESKTOP.height);
	await shot("several-light");
	await browser.evaluate(`${row(QUESTION)}.click()`);
	await browser.wait(`document.querySelectorAll('${PIN} [data-pinned-row][aria-expanded="true"]').length === 0`);
	// All hidden at once, and back.
	await browser.click("[data-pinned-fold]");
	await rows(0);
	await text("[data-pinned-count]", "3");
	assert.ok((await browser.box(PIN)).height < 60, "one line");
	await shot("hidden-light");
	await browser.click("[data-pinned-fold]");
	await rows(3);
	await press("Where is the key?");
	await value(`${PIN} textarea`, "Under the pot");
	// A link leads to its card, where what was typed is.
	await browser.click("[data-pinned-title]");
	await browser.wait(`!document.querySelector("${PIN}")?.textContent.includes("Where is the key?")`);
	await value(`${THREAD} textarea`, "Under the pot");
	// The list still moves to it: a press waits, as a person's would.
	await browser.evaluate("new Promise((done) => setTimeout(done, 700))");
	await browser.click(`${THREAD} form:has(textarea) button[type=submit]`);
	assert.deepEqual(await w.told(), { status: "resolved", text: "Under the pot" });
	// The access, given from here alone: Pi's sheet, from its card.
	await scroll(500, `document.querySelectorAll("${PIN} [data-pinned-row]").length === 2`);
	await press("Admin");
	await browser.wait(
		`document.querySelector("${PIN} [data-pinned-item] :not(li) button:not([data-pinned-row])") !== null`,
	);
	await browser.evaluate(
		`[...document.querySelectorAll("${PIN} [data-pinned-item] button")].findLast((e) => e.closest("[inert]") === null && !e.matches("[data-pinned-row]")).click()`,
	);
	await browser.settled("[role=dialog]");
	await browser.evaluate("[...document.querySelectorAll('[role=dialog] button')].at(-1).click()");
	await there("[role=dialog]", false);
	await rows(0);
	await text(PIN, QUESTION);
	clean();
});

it("goes from one question to the next by keyboard alone", async () => {
	narrow = false;
	w = await world({
		asks: `${ask("Where is the key?")}${ask(QUESTION, CHOICES)}${ask("Which day?")}`,
		last: "Which day?",
	});
	const { browser } = w;
	await w.asked();
	await browser.wait(`document.querySelectorAll("${PIN} [data-pinned-row]").length === 3`);
	const send = async () => {
		const key = {
			key: "Enter",
			code: "Enter",
			windowsVirtualKeyCode: 13,
			modifiers: process.platform === "darwin" ? 4 : 2,
		};
		await browser.call("Input.dispatchKeyEvent", { type: "rawKeyDown", ...key });
		await browser.call("Input.dispatchKeyEvent", { type: "keyUp", ...key });
	};
	const write = (words: string) => browser.call("Input.insertText", { text: words });
	const opened = (words: string) =>
		browser.wait(
			`document.activeElement.matches("${PIN} textarea") && document.querySelector("${PIN} form").closest("[data-pinned-item]").textContent.includes(${JSON.stringify(words)})`,
		);
	await browser.click(`${PIN} textarea`);
	await write("Under the pot");
	await send();
	await opened(QUESTION);
	// From a choice as well.
	await browser.click(`${PIN} [role=radio]`);
	await send();
	// The last one, its list gone with it.
	await opened("Which day?");
	await write("Monday");
	await send();
	await there(PIN, false);
	await browser.wait(`document.activeElement.closest("[data-composer]") !== null`);
	for (const words of ["Under the pot", CHOICES[0]!, "Monday"])
		await browser.wait(`document.querySelector("${THREAD}").textContent.includes(${JSON.stringify(words)})`);
	clean();
});

it("fits a phone, dark", async () => {
	narrow = true;
	w = await world({ viewport: PHONE, colorScheme: "dark" });
	await w.asked();
	await there(`${PIN} [data-pinned-count]`);
	await shot("hidden-phone-dark");
	await w.browser.click("[data-pinned-fold]");
	await there(`${PIN}[data-unfolded]`);
	await fits(PHONE.height);
	assert.equal(await w.browser.evaluate("document.documentElement.scrollWidth"), PHONE.width);
	await shot("unfolded-phone-dark");
	clean();
});

it("goes with the plugin and comes back with it, on a page that stays open", async () => {
	narrow = false;
	w = await world({ plugins: BESIDE });
	await cp(ROOT, join(w.server.userRoot, "pinned-requests"), {
		recursive: true,
		filter: (path) => !/\/(test|docs)$/.test(path),
	});
	await w.server.apply(context);
	await w.asked();
	await there(PIN);
	const turn = async (on: boolean) => {
		const { value: runtime } = await w.server.host.registry(ServerRuntime, context);
		const request = { plugins: ["mirko.pinned-requests"], on };
		const answer = await runtime.plugins.change({ kind: "switch", request }, context);
		assert.notEqual(answer.kind, "refused", JSON.stringify(answer));
	};
	await turn(false);
	await there(PIN, false);
	await turn(true);
	await there(PIN);
	clean();
});

it("pins nothing on a later Pi whose composer has another shape", async () => {
	narrow = false;
	const api = await realpath(fileURLToPath(import.meta.resolve("@earendil-works/pi-roam/v1")));
	const copy = join(await realpath(await mkdtemp(join(tmpdir(), "pinned-requests-"))), "transcript");
	await cp(join(api.slice(0, api.indexOf("/pi-roam/dist/")), "pi-roam/plugins/transcript"), copy, { recursive: true });
	const file = join(copy, "web.tsx");
	const source = await readFile(file, "utf8");
	const edited = `import { memo } from "react";\n${source.replace(/componentOf\(SessionComposer, (.*)\),\n/, "componentOf(SessionComposer, memo($1) as never),\n")}`;
	assert.ok(edited.includes("SessionComposer, memo("), "the edit applies");
	await writeFile(file, edited);
	w = await world({ shipped: [copy], leaveOut: ["transcript"] });
	await w.asked();
	await there("[data-composer]");
	await w.browser.evaluate("new Promise((done) => setTimeout(done, 1000))");
	assert.equal(await w.browser.evaluate(`document.querySelector("${PIN}") === null`), true);
	clean();
});
