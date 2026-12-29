// The Requests tab in the whole app, in a throwaway Pi, beside the plugins it meets: real agents ask, wait and run
// scripts, the page answers, ticks and stops.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { cp, mkdtemp, readFile, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	Question,
	type SessionId,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeThing, ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { callAnswer } from "@earendil-works/pi-roam/v1/testing";
import { type World, world } from "../../session-tabs/test/world.ts";
import type { Book } from "../lines.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SHOTS = join(process.env.SHOTS_DIR ?? tmpdir(), "requests");
const folder = (name: string) => join(ROOT, "..", name);
const TABS = folder("session-tabs");
const BESIDE = [TABS, folder("free-answer"), folder("pinned-requests")];

let w: World;
/** Where what waits is kept, each test's own. */
let home = "";

beforeEach(() => {
	home = mkdtempSync(join(tmpdir(), "requests-"));
	process.env.PI_REQUESTS = home;
	process.env.PI_REQUESTS_COMMANDS = "on";
});

afterEach(async () => {
	await w?.close();
});

type Ask = { readonly question: string; readonly choices?: readonly string[]; readonly why: string };
const GATE: Ask = {
	question: "Which colour for the garden gate?",
	choices: ["Green, as the fence", "Dark blue"],
	why: "The paint is ordered tonight.",
};
const KEY: Ask = { question: "Where is the key of the shed?", why: "The mower is inside." };
const HOSE: Ask = { question: "May I cut the old hose?", choices: ["Yes", "No"], why: "It leaks near the tap." };
const LONG: Ask = {
	question:
		"The pear tree by the wall has lost a third of its leaves since Sunday, and two branches are dry down to the trunk. I can cut them now, which stops the disease but costs this year's fruit, or treat the soil first and look again in ten days, at the risk that it spreads to the plum tree beside it. What do you want me to do?",
	choices: [
		"Cut the two dry branches now, and lose this year's pears",
		"Treat the soil first, and look again in ten days before cutting anything",
		"Do nothing yet: I want to see it myself",
	],
	why: "The gardener comes tomorrow morning, and he needs to know which tools to bring for the day.",
};
const UNDERSTOOD = "Understood, I go on.";

const ask = (made: Ask) => `await tools.pi__things__workspace__ask(${JSON.stringify(made)});`;

/**
 * A session of `project` whose agent runs `code`, then says it asked, then answers what it is told. On an `account` its
 * logo shows, but an answer would be sent there: only for a session nobody answers.
 */
async function asking(project: WorkspaceId, name: string, code: string, account?: "anthropic"): Promise<SessionId> {
	const session = await w.session(project, name);
	await w.run(project, session, {
		said: "Go on with the garden.",
		script: [callAnswer("codemode", { code }), "I asked you.", UNDERSTOOD],
		seen: "I asked you.",
		...(account === undefined ? {} : { account }),
	});
	return session;
}

const TAB = "[data-requests-tab]";
const PAGE = "[data-requests]";
const holds = (expression: string) => w.browser.wait(expression);
const there = (selector: string, is = true) =>
	holds(`(document.querySelector(${JSON.stringify(selector)}) !== null) === ${is}`);
const counts = (count: number) =>
	holds(`document.querySelector(${JSON.stringify(TAB)})?.dataset.requestsTab === "${count}"`);
/** The page's cards, each once it has its words, in this order. */
const lists = (questions: readonly string[]) =>
	holds(`(() => {
		const words = [...document.querySelectorAll("${PAGE} [data-question]")].map((e) => e.textContent);
		const wanted = ${JSON.stringify(questions)};
		return words.length === wanted.length && wanted.every((each, at) => words[at].includes(each));
	})()`);
const settle = (ms: number) => w.browser.evaluate(`new Promise((done) => setTimeout(done, ${ms}))`);
/** Once nothing moves, the pointer away from the row. */
const shot = async (name: string) => {
	await w.browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1200, y: 700 });
	await settle(700);
	await w.browser.screenshot(join(SHOTS, `${name}.png`));
};
const both = async (name: string) => {
	await shot(`${name}-light`);
	await w.browser.colorScheme("dark");
	await shot(`${name}-dark`);
	await w.browser.colorScheme("light");
};
const openPage = async () => {
	await w.browser.click(TAB);
	await there(`${TAB}[aria-current]`);
	await there(PAGE);
};
const clean = () => {
	assert.deepEqual(w.browser.errors, []);
	assert.deepEqual(w.server.errors, []);
	assert.deepEqual(w.server.pageErrors, []);
};

it("stays with no question, then shows one asked meanwhile, and goes back with the close key", async () => {
	w = await world({ plugins: [...BESIDE, ROOT] });
	const project = await w.project("Garden");
	const main = await w.session(project, "Garden main", "anthropic");
	await w.session(project, "seeds", "openai");
	await w.open(main);
	await counts(0);
	await openPage();
	await says("questions", "No question.");
	await there("[data-coding-sidebar]");
	await both("none");
	await asking(project, "gate", ask(GATE), "anthropic");
	await counts(1);
	await lists([GATE.question]);
	await both("one");
	const mod = process.platform === "darwin" ? 4 : 2;
	for (const type of ["rawKeyDown", "keyUp"])
		await w.browser.call("Input.dispatchKeyEvent", {
			type,
			key: "w",
			code: "KeyW",
			windowsVirtualKeyCode: 87,
			modifiers: mod,
		});
	await holds(`document.querySelector("[data-session-tab][aria-current]")?.dataset.sessionTab === "${main}"`);
	await counts(1);
	clean();
});

const ACCESS = "To put the tools back.";
const ADMIN = "Admin for an agent";
const BENCH = "Which wood for the bench?";
const FIVE = [GATE.question, LONG.question, KEY.question, HOSE.question, ADMIN];
/** Five sessions of a project that ask, and one of another project; answers the project's main session and that one. */
async function garden(account?: "anthropic"): Promise<{ readonly main: SessionId; readonly bench: SessionId }> {
	const project = await w.project("Garden");
	const main = await w.session(project, "Garden main", "anthropic");
	await asking(project, "gate", ask(GATE), account);
	const other = ask({ question: BENCH, why: "The saw is free." });
	const bench = await asking(await w.project("Workshop"), "bench", other, account);
	await asking(project, "pear tree", ask(LONG), account);
	await asking(project, "shed", ask(KEY), account);
	await asking(project, "watering", ask(HOSE), account);
	const access = JSON.stringify({ workspace: project, why: ACCESS });
	await asking(project, "compost", `await tools.pi__things__workspace__ask_elevation(${access});`, account);
	return { main, bench };
}
const at = (index: number) => `${PAGE} [data-question]:nth-of-type(${index})`;
/** A list's own words, once they are these. */
const says = (list: string, words: string) =>
	holds(`document.querySelector('[data-requests-list="${list}"]')?.textContent.includes(${JSON.stringify(words)})`);
const bookFile = () => join(home, "requests.json");
const book = (): Book => JSON.parse(readFileSync(bookFile(), "utf8"));
const shownTab = (name: string) =>
	holds(`document.querySelector("[data-session-tab][aria-current]")?.textContent.startsWith("${name}")`);

it("lists the project's open questions, the oldest first, one unfolded at a time", async () => {
	w = await world({ plugins: [...BESIDE, ROOT] });
	const { main, bench } = await garden("anthropic");
	await w.open(main);
	await counts(5);
	await openPage();
	await lists(FIVE);
	const unfolded = () =>
		w.browser.evaluate(
			`[...document.querySelectorAll("${PAGE} [data-question]")].flatMap((e, i) => (e.matches("[data-unfolded]") ? i + 1 : []))`,
		);
	assert.deepEqual(await unfolded(), [1]);
	await both("five");
	await w.browser.click(`${at(2)} button`);
	await holds(`document.querySelector("${at(2)}").matches("[data-unfolded]")`);
	assert.deepEqual(await unfolded(), [2]);
	await both("long");
	await w.browser.click(`${at(5)} button`);
	await holds(`document.querySelector("${at(5)}").textContent.includes(${JSON.stringify(ACCESS)})`);
	await shot("access-light");
	await w.browser.click(`${at(5)} button`);
	await holds(`document.querySelector("${PAGE} [data-question][data-unfolded]") === null`);
	// The other project has its own.
	await w.open(bench);
	await counts(1);
	await openPage();
	await lists([BENCH]);
	clean();
});

it("answers there, says so and unfolds the next, leads to each in its conversation, drops one answered in its own", async () => {
	w = await world({ plugins: [...BESIDE, ROOT] });
	const { browser } = w;
	await w.open((await garden()).main);
	await openPage();
	await lists(FIVE);

	// From a choice, by keyboard: the next question unfolds and its first control has the focus.
	await browser.click(`${at(1)} [role=radio]`);
	const enter = {
		key: "Enter",
		code: "Enter",
		windowsVirtualKeyCode: 13,
		modifiers: process.platform === "darwin" ? 4 : 2,
	};
	await browser.call("Input.dispatchKeyEvent", { type: "rawKeyDown", ...enter });
	await browser.call("Input.dispatchKeyEvent", { type: "keyUp", ...enter });
	await holds(
		`document.querySelector("[data-question-settled]")?.textContent.includes("Answered: ${GATE.choices![0]}")`,
	);
	await lists(FIVE.slice(1));
	await counts(4);
	await holds(
		`document.activeElement.closest("[data-question]") === document.querySelector("${PAGE} [data-question]")`,
	);
	await there("[data-question-settled]", false);
	await browser.click(`${at(2)} button`);
	await browser.type(`${at(2)} textarea`, "Under the pot");
	await browser.click(`${at(2)} button[type=submit]`);
	await lists([LONG.question, HOSE.question, ADMIN]);
	await counts(3);

	await there("[data-question-settled]", false);
	await browser.click(`${at(2)} [data-question-from]`);
	await shownTab("watering");
	await holds(`location.href.includes("~entry")`);
	const card = "[data-transcript-scroller] form:has([role=radio])";
	await there(card);
	// The conversation still scrolls to it.
	await settle(800);
	await browser.click(`${card} [role=radio]`);
	await browser.click(`${card} button[type=submit]`);
	await holds(`document.body.textContent.includes(${JSON.stringify(UNDERSTOOD)})`);
	await counts(2);
	await browser.click(TAB);
	await lists([LONG.question, ADMIN]);

	// What the page sent reached the agent that waited for it.
	await browser.click(`[data-session-tab]:nth-of-type(4)`);
	await shownTab("shed");
	await holds(`document.body.textContent.includes("Under the pot")`);
	await holds(`document.body.textContent.includes(${JSON.stringify(UNDERSTOOD)})`);
	clean();
});

/** Says `said` to `session`'s agent, whose script runs `code` and answers with what it returned. */
const acts = (project: WorkspaceId, session: SessionId, code: string, more: readonly string[] = []) =>
	w.run(project, session, {
		said: "Go on.",
		script: [callAnswer("codemode", { code }), "Put there.", ...more],
		seen: "Put there.",
	});

it("shows what an agent puts in, ticked and told, in its project alone", async () => {
	w = await world({ plugins: [...BESIDE, ROOT] });
	const project = await w.project("Garden");
	const other = await w.project("Workshop");
	const main = await w.session(project, "Garden main");
	const bench = await w.session(other, "bench");
	const code = `
await tools.mirko__requests__todo({ what: "Turn the water on", why: "In the cellar. Then I water the beds.", ticket: "G-1" });
await tools.mirko__requests__todo({ what: "Buy the paint", why: "At the shop, before noon." });
await tools.mirko__requests__wait({ what: "Owes the colour of the gate", who: "Bea", since: "2026-12-18" });
await tools.mirko__requests__wait({ what: "I prune the roses", on: "2099-02-01", at: "09:30" });
const { line } = await tools.mirko__requests__wait({ what: "I paint the bench", once: "Dry weather" });
await tools.mirko__requests__wait({ what: "Gone at once", who: "Cy" }).then(({ line }) => tools.mirko__requests__settle({ line, why: "asked by mistake" }));
await tools.mirko__requests__change({ line, what: "I paint the bench blue" });
const { waiting } = await tools.mirko__requests__list({});
if (waiting.length !== 3) throw new Error("list");`;
	await acts(project, main, code, [UNDERSTOOD]);
	await w.open(bench);
	await counts(0);
	await openPage();
	await says("todo", "Nothing to do.");
	await says("waiting", "Nobody and nothing is waited for.");
	await w.open(main);
	await counts(2);
	await openPage();
	await says("todo", "Turn the water on");
	await says("waiting", "Bea");
	await says("waiting", "Owes the colour of the gate");
	await says("waiting", "at 9:30");
	const undated = "[data-requests-undated]";
	assert.doesNotMatch(await w.browser.text(PAGE), /bench blue/);
	await w.browser.click(undated);
	await says("waiting", "I paint the bench blue");
	await both("lines");
	assert.match(readFileSync(join(home, "done.jsonl"), "utf8"), /asked by mistake.*Gone at once/);

	// Ticked by its words, and taken back in time.
	const first = "[data-todo]";
	await w.browser.click(`${first} label`);
	await there(`${first}[data-done]`);
	await says("todo", "Garden main is told");
	await counts(1);
	await w.browser.click(`${first} [role=checkbox]`);
	await there(`${first}[data-done]`, false);
	await counts(2);
	await w.browser.click(`${first} [role=checkbox]`);
	await holds(`document.querySelectorAll("${first}").length === 1`);
	assert.deepEqual(
		book().todo.map(({ what }) => what),
		["Buy the paint"],
	);
	await w.open(main);
	await holds(`document.body.textContent.includes(${JSON.stringify(UNDERSTOOD)})`);
	clean();
});

it("has a project's lines with those of the projects inside it, and an archived session's with the main one", async () => {
	w = await world({ plugins: [...BESIDE, ROOT] });
	const garden = await w.project("Garden");
	const pond = await w.project("Pond", garden);
	const workshop = await w.project("Workshop");
	const main = await w.session(garden, "Garden main");
	const fish = await w.session(pond, "fish");
	const bench = await w.session(workshop, "bench");
	const old = await w.session(workshop, "old");
	await w.archive(workshop, old);
	const todo = (id: string, tell?: SessionId) => ({ id, what: `Do ${id}`, ...(tell === undefined ? {} : { tell }) });
	writeFileSync(
		bookFile(),
		JSON.stringify({
			main,
			todo: [todo("for-main"), todo("for-fish", fish), todo("for-bench", bench), todo("for-old", old)],
			waiting: [],
		}),
	);
	const todos = (ids: readonly string[]) =>
		holds(
			`JSON.stringify([...document.querySelectorAll("[data-todo]")].map((e) => e.dataset.todo)) === ${JSON.stringify(JSON.stringify(ids))}`,
		);
	for (const [session, ids] of [
		[main, ["for-main", "for-fish", "for-old"]],
		[fish, ["for-fish"]],
		[bench, ["for-bench"]],
	] as const) {
		await w.open(session);
		await counts(ids.length);
		await openPage();
		await todos(ids);
	}
	clean();
});

it("runs an agent's script beside its conversation, stops it with all it started, and tells its end", async () => {
	w = await world({ plugins: [...BESIDE, ROOT] });
	const project = await w.project("Garden");
	const main = await w.session(project, "Garden main");
	const mark = join(home, "mark");
	const command = `(sleep 71.01; touch ${mark}) & echo at work; sleep 71.02; touch ${mark}`;
	const code = `
await tools.mirko__requests__run({ title: "The tests", command: ${JSON.stringify(command)}, minutes: 5 });
await tools.mirko__requests__run({ title: "A quick one", command: "pwd; echo all green" });`;
	const started = Date.now();
	await acts(project, main, code, [UNDERSTOOD, "The second is told."]);
	assert.ok(Date.now() - started < 20_000, "the conversation is free at once");
	await w.open(main);
	await openPage();
	await says("scripts", "The tests");
	await says("scripts", "stops by itself after 5 min");
	await both("script");
	await w.browser.click(`[data-script] button`);
	await says("scripts", "Stopped. Garden main is told.");
	await says("scripts", "No script at work.");
	await w.browser.click(`[data-session-tab]`);
	await holds(`document.body.textContent.includes("The second is told.")`);
	assert.match(await w.browser.text("[data-transcript-scroller]"), /A quick one.*Ended well.*all green/s);
	assert.equal(existsSync(mark), false);
	clean();
});

it("takes nothing from a Private session", async () => {
	w = await world({ plugins: [...BESIDE, ROOT] });
	const project = await w.project("Garden");
	const secret = await w.session(project, "secret");
	await w.setPrivate(secret, true);
	const tried = (call: string) => `await (${call}).then(() => "TOOK", (error) => "REFUSED " + error.message)`;
	const code = `text(${tried(`tools.mirko__requests__wait({ what: "Told", who: "Bea" })`)});
text(${tried(`tools.mirko__requests__run({ title: "Told", command: "true" })`)});`;
	await acts(project, secret, code);
	assert.equal(existsSync(bookFile()), false);
	assert.deepEqual(readdirSync(join(home, "runs")), []);
	assert.deepEqual(w.server.errors, []);
});

it("takes the lines of the file's main session, Private too", async () => {
	w = await world({ plugins: [...BESIDE, ROOT] });
	const project = await w.project("Garden");
	const main = await w.session(project, "Garden main");
	await w.setPrivate(main, true);
	writeFileSync(bookFile(), JSON.stringify({ main, todo: [], waiting: [] }));
	await acts(project, main, `await tools.mirko__requests__wait({ what: "The seeds", who: "Bea" });`);
	assert.deepEqual(
		book().waiting.map(({ what }) => what),
		["The seeds"],
	);
	assert.deepEqual(w.server.errors, []);
});

it("gives agents no way to run a command unless Pi was started so", async () => {
	delete process.env.PI_REQUESTS_COMMANDS;
	w = await world({ plugins: [...BESIDE, ROOT] });
	const project = await w.project("Garden");
	const main = await w.session(project, "Garden main");
	const mark = join(home, "mark");
	const code = `const said = [];
try { await tools.mirko__requests__run({ title: "x", command: "touch ${mark}" }); } catch { said.push("run"); }
await tools.mirko__requests__wait({ what: "x", who: "Bea", check: { run: "touch ${mark}" } }).catch(() => said.push("check"));
await tools.mirko__requests__todo({ what: "Refused " + said.join(" and "), why: "x" });`;
	await acts(project, main, code);
	assert.equal(book().todo[0]?.what, "Refused run and check");
	assert.equal(existsSync(mark), false);
	clean();
});

it("says why the file can't be read, and writes nothing over it", async () => {
	writeFileSync(bookFile(), "{");
	w = await world({ plugins: [...BESIDE, ROOT] });
	const project = await w.project("Garden");
	const main = await w.session(project, "Garden main");
	await w.open(main);
	await openPage();
	await holds(`document.querySelector("${PAGE}").textContent.includes("can't be read")`);
	assert.equal(readFileSync(bookFile(), "utf8"), "{");
	writeFileSync(bookFile(), JSON.stringify({ todo: [{ id: "a", what: "Mended" }], waiting: [] }));
	await says("todo", "Mended");
	clean();
});

it("shows a call that waits for a yes, and lets it run", async () => {
	// Pi's own recipe of a gate: the request comes from a call under way, not from a finished answer.
	const api = fileURLToPath(import.meta.resolve("@earendil-works/pi-roam/v1"));
	const gate = join(api.slice(0, api.indexOf("/pi-roam/dist/")), "pi-roam/docs/recipes/rc-approvals");
	w = await world({ plugins: [...BESIDE, ROOT, gate] });
	const project = await w.project("Garden");
	const shed = await w.session(project, "shed");
	const { RulesKind } = await import(join(gate, "contract.ts"));
	await w.server.host.root(async (ctx) => {
		const by = { kind: "person", person: w.page.as.person } as const;
		const input = { rules: "otherwise ask" };
		await makeThing(await ctx.get(Things, {}), RulesKind, { workspace: project, name: "Rules", input, by }, ctx);
	}, context);
	const command = `touch ${join(w.server.home, "watered")}`;
	const run = w.run(project, shed, {
		said: "Water the beds.",
		script: [
			callAnswer("codemode", { code: `return await tools.bash(${JSON.stringify({ command })});` }),
			UNDERSTOOD,
		],
		seen: UNDERSTOOD,
	});
	await w.open(shed);
	await counts(1);
	await openPage();
	await lists([command]);
	assert.equal(existsSync(join(w.server.home, "watered")), false, "it waits");
	await shot("approval-light");
	await w.browser.evaluate(`[...document.querySelectorAll("${at(1)} button")].at(-1).click()`);
	await run;
	assert.ok(existsSync(join(w.server.home, "watered")));
	await counts(0);
	clean();
});

it("shows one no session asks, whole", async () => {
	w = await world({ plugins: [...BESIDE, ROOT] });
	const project = await w.project("Garden");
	const gate = await w.session(project, "gate");
	await (await w.server.client(w.page.as, context)).root(async (ctx) => {
		const place = await ctx.get(Workspace, { workspace: project });
		const input = { question: KEY.question };
		await withTicks(place, "request")!.raise({ type: Question.name, input, why: KEY.why }, ctx);
	}, context);
	await w.open(gate);
	await counts(1);
	await openPage();
	await lists([KEY.question]);
	await shot("no-session-light");
	await w.browser.type(`${at(1)} textarea`, "Under the pot");
	await w.browser.click(`${at(1)} button[type=submit]`);
	await says("questions", "No question.");
	await counts(0);
	clean();
});

it("drops one its agent withdraws", async () => {
	w = await world({ plugins: [...BESIDE, ROOT] });
	const project = await w.project("Garden");
	const gate = await asking(project, "gate", ask(GATE));
	await w.open(gate);
	await counts(1);
	await openPage();
	await lists([GATE.question]);
	const code = `const { request } = await tools.pi__things__workspace__ask(${JSON.stringify(KEY)});
await tools.bash({ command: "sleep 4" });
await tools.pi__things__workspace__withdraw({ request });`;
	const done = asking(project, "shed", code);
	await lists([GATE.question, KEY.question]);
	await lists([GATE.question]);
	await counts(1);
	await done;
	clean();
});

it("goes with the plugin and comes back, on a page that stays open", async () => {
	w = await world({ plugins: BESIDE });
	await cp(ROOT, join(w.server.userRoot, "requests"), {
		recursive: true,
		filter: (path) => !/\/(test|docs)$/.test(path),
	});
	await w.server.apply(context);
	const project = await w.project("Garden");
	const gate = await asking(project, "gate", ask(GATE));
	const turn = async (name: string, on: boolean) => {
		const { value: runtime } = await w.server.host.registry(ServerRuntime, context);
		const answer = await runtime.plugins.change(
			{ kind: "switch", request: { plugins: [`mirko.${name}`], on } },
			context,
		);
		assert.notEqual(answer.kind, "refused", JSON.stringify(answer));
	};
	await w.open(gate);
	await openPage();
	await lists([GATE.question]);
	await turn("requests", false);
	await there(PAGE, false);
	await there(TAB, false);
	await w.open(gate);
	await there("[data-session-tab]");
	await turn("requests", true);
	await counts(1);
	await openPage();
	await lists([GATE.question]);
	clean();
});

it("offers no tab on a later Pi whose hosted view has another shape", async () => {
	const api = await realpath(fileURLToPath(import.meta.resolve("@earendil-works/pi-roam/v1")));
	const copy = join(await realpath(await mkdtemp(join(tmpdir(), "requests-"))), "things");
	await cp(join(api.slice(0, api.indexOf("/pi-roam/dist/")), "pi-roam/plugins/things"), copy, { recursive: true });
	const file = join(copy, "web.tsx");
	const source = await readFile(file, "utf8");
	const edited = `import { memo } from "react";\n${source.replace("componentOf(HostedView, HostedViewPart)", "componentOf(HostedView, memo(HostedViewPart) as never)")}`;
	assert.ok(edited.includes("HostedView, memo("), "the edit applies");
	await writeFile(file, edited);
	w = await world({ plugins: [...BESIDE, ROOT], shipped: [copy], leaveOut: ["things"] });
	const project = await w.project("Garden");
	const gate = await w.session(project, "gate");
	await w.open(gate);
	await there("[data-session-tab]");
	await settle(1000);
	assert.equal(await w.browser.evaluate(`document.querySelector("${TAB}") === null`), true);
	clean();
});
