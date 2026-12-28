// The Questions tab in the whole app, in a throwaway Pi, beside the plugins it meets: real agents ask, the page answers.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { cp, mkdtemp, readFile, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, it } from "node:test";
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

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SHOTS = join(process.env.SHOTS_DIR ?? tmpdir(), "project-questions");
const folder = (name: string) => join(ROOT, "..", name);
const TABS = folder("session-tabs");
const BESIDE = [TABS, folder("free-answer"), folder("pinned-requests")];

let w: World;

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

const TAB = "[data-questions-tab]";
const PAGE = "[data-project-questions]";
const holds = (expression: string) => w.browser.wait(expression);
const there = (selector: string, is = true) =>
	holds(`(document.querySelector(${JSON.stringify(selector)}) !== null) === ${is}`);
const counts = (count: number) =>
	holds(`document.querySelector(${JSON.stringify(TAB)})?.dataset.questionsTab === "${count}"`);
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
	await there("[data-no-questions]");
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
const FIVE = [GATE.question, LONG.question, KEY.question, HOSE.question, ACCESS];
/** Five sessions of a project that ask, and one of another project; answers the project's main session. */
async function garden(account?: "anthropic"): Promise<SessionId> {
	const project = await w.project("Garden");
	const main = await w.session(project, "Garden main", "anthropic");
	await asking(project, "gate", ask(GATE), account);
	const other = ask({ question: "Which wood for the bench?", why: "The saw is free." });
	await asking(await w.project("Workshop"), "bench", other, account);
	await asking(project, "pear tree", ask(LONG), account);
	await asking(project, "shed", ask(KEY), account);
	await asking(project, "watering", ask(HOSE), account);
	const access = JSON.stringify({ workspace: project, why: ACCESS });
	await asking(project, "compost", `await tools.pi__things__workspace__ask_elevation(${access});`, account);
	return main;
}
const at = (index: number) => `${PAGE} [data-question]:nth-of-type(${index})`;
const shownTab = (name: string) =>
	holds(`document.querySelector("[data-session-tab][aria-current]")?.textContent.startsWith("${name}")`);

it("lists every open question of the project alone, the oldest first", async () => {
	w = await world({ plugins: [...BESIDE, ROOT] });
	await w.open(await garden("anthropic"));
	await counts(5);
	await openPage();
	await lists(FIVE);
	await both("five");
	const show = (index: number) =>
		w.browser.evaluate(`document.querySelector("${at(index)}").scrollIntoView({ block: "center" })`);
	await show(2);
	await both("long");
	await show(5);
	await both("access");
	clean();
});

it("answers there, leads to each in its conversation, and drops one answered in its own", async () => {
	w = await world({ plugins: [...BESIDE, ROOT] });
	const { browser } = w;
	await w.open(await garden());
	await openPage();
	await lists(FIVE);

	// From a choice, by keyboard: the next question's first control has the focus.
	await browser.click(`${at(1)} [role=radio]`);
	const enter = {
		key: "Enter",
		code: "Enter",
		windowsVirtualKeyCode: 13,
		modifiers: process.platform === "darwin" ? 4 : 2,
	};
	await browser.call("Input.dispatchKeyEvent", { type: "rawKeyDown", ...enter });
	await browser.call("Input.dispatchKeyEvent", { type: "keyUp", ...enter });
	await lists(FIVE.slice(1));
	await holds(`document.activeElement.closest("[data-question]") === document.querySelector("${at(1)}")`);
	await counts(4);
	await browser.type(`${at(2)} textarea`, "Under the pot");
	await browser.click(`${at(2)} button[type=submit]`);
	await lists([LONG.question, HOSE.question, ACCESS]);
	await counts(3);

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
	await lists([LONG.question, ACCESS]);

	// What the page sent reached the agent that waited for it.
	await browser.click(`[data-session-tab]:nth-of-type(4)`);
	await shownTab("shed");
	await holds(`document.body.textContent.includes("Under the pot")`);
	await holds(`document.body.textContent.includes(${JSON.stringify(UNDERSTOOD)})`);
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
	await there("[data-no-questions]");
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
	await cp(ROOT, join(w.server.userRoot, "project-questions"), {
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
	await turn("project-questions", false);
	await there(PAGE, false);
	await there(TAB, false);
	await w.open(gate);
	await there("[data-session-tab]");
	await turn("project-questions", true);
	await counts(1);
	await openPage();
	await lists([GATE.question]);
	clean();
});

it("offers no tab on a later Pi whose hosted view has another shape", async () => {
	const api = await realpath(fileURLToPath(import.meta.resolve("@earendil-works/pi-roam/v1")));
	const copy = join(await realpath(await mkdtemp(join(tmpdir(), "project-questions-"))), "things");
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
