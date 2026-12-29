// The button in the whole app, and what the agents' own commands are after a press of it.
import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { PHONE } from "@earendil-works/pi-roam/v1/testing";
import { SHOTS, type World, world } from "./world.ts";

let w: World;

afterEach(async () => {
	await w?.close();
});

const BUTTON = "[data-github-account]";
const LIST = "[data-github-accounts]";
const item = (login: string) => `[data-github-accounts-item="${login}"]`;
/** Who GitHub, git and a secret of the account say a command is. */
const WHO = 'echo $(gh api user -q .login) $(git config user.email) "$GARDEN_KEY"';
const HOME = "ann-home ann@home.example home's $1 key";
const WORK = "ann-work ann@work.example work-key";
const COMMIT = "git init -q repo && cd repo && git commit -q --allow-empty -m one && git log -1 --format=%ae";
const PIS = "ann-machine ann@machine.example";

const shot = async (name: string) => {
	await w.browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 200, y: 300 });
	await w.browser.evaluate("new Promise((done) => setTimeout(done, 400))");
	await w.browser.screenshot(join(SHOTS, `${name}.png`));
};
const shows = (login: string, which: "own" | "other") =>
	w.browser.wait(
		`document.querySelector("${BUTTON}")?.textContent === "${login}" && document.querySelector("${BUTTON}").dataset.githubAccount === "${which}"`,
	);
const list = async () => {
	await w.browser.click(BUTTON);
	await w.browser.settled(LIST);
};
const pick = async (login: string) => {
	await list();
	await w.browser.click(item(login));
	// Closed, it stays in the page, hidden.
	await w.browser.wait(`document.querySelector("${LIST}")?.checkVisibility() !== true`);
};
/** Nothing went wrong that a person, the browser's console or the server's log would show, and no secret got out. */
const clean = async () => {
	const { browser } = w;
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(w.server().errors, []);
	assert.deepEqual(w.server().pageErrors, []);
	const page = await browser.evaluate<string>("document.documentElement.outerHTML");
	assert.doesNotMatch(page + browser.console.join("\n"), /made-up-(home|work)/);
};

it("each session works as its own account, a pick changes one alone, and a restart changes none", async () => {
	w = await world();
	const garden = await w.project("Garden", "home");
	const shed = await w.project("Shed", "work");
	const gate = await w.session(garden, "gate", [WHO, WHO, WHO, WHO]);
	const roof = await w.session(shed, "roof", [WHO, WHO, WHO, COMMIT, WHO]);
	assert.deepEqual(await Promise.all([w.go(gate), w.go(roof)]), [HOME, WORK]);
	await w.open(gate);
	await shows("ann-home", "own");
	await pick("ann-work");
	await shows("ann-work", "other");
	assert.deepEqual(await Promise.all([w.go(gate), w.go(roof)]), [WORK, WORK]);
	await w.open(roof);
	await shows("ann-work", "own");
	await pick("ann-home");
	await shows("ann-home", "other");
	assert.deepEqual(await Promise.all([w.go(gate), w.go(roof)]), [WORK, HOME]);
	// The shed's folder is the work account's: a commit there is still the account's in use.
	assert.equal(await w.go(roof), "ann@home.example");
	await clean();
	await w.restart();
	assert.deepEqual([await w.used(gate), await w.used(roof)], ["work", "home"]);
	assert.deepEqual(await Promise.all([w.go(gate), w.go(roof)]), [WORK, HOME]);
});

it("switched off, the row and the commands are Pi's own", async () => {
	w = await world();
	const shed = await w.project("Shed", "work");
	const roof = await w.session(shed, "roof", [WHO, WHO, WHO]);
	await w.open(roof);
	await shows("ann-work", "own");
	assert.equal(await w.go(roof), WORK);
	await w.turn(false);
	await w.browser.wait(`document.querySelector("${BUTTON}") === null`);
	await w.browser.wait("document.querySelector('[data-composer-footer] [data-providers-model-trigger]') !== null");
	assert.equal(await w.go(roof), PIS);
	await w.turn(true);
	await shows("ann-work", "own");
	assert.equal(await w.go(roof), WORK);
	await clean();
});

it("with one account there is no button", async () => {
	w = await world({ profiles: ["work"] });
	const shed = await w.project("Shed", "work");
	const roof = await w.session(shed, "roof", [WHO, WHO, WHO]);
	await w.open(roof);
	assert.equal(await w.go(roof), PIS);
	assert.equal(await w.browser.evaluate(`document.querySelector("${BUTTON}") === null`), true);
	await clean();
});

for (const colorScheme of ["light", "dark"] as const)
	it(`shows the account, the list and the other folder's in orange, ${colorScheme}`, async () => {
		w = await world({ colorScheme });
		const shed = await w.project("Shed", "work");
		await w.open(await w.session(shed, "roof"));
		await shows("ann-work", "own");
		await shot(`own-${colorScheme}`);
		await pick("ann-home");
		await shows("ann-home", "other");
		await shot(`other-${colorScheme}`);
		await list();
		await shot(`list-${colorScheme}`);
		await clean();
	});

it("fits a phone", async () => {
	w = await world({ viewport: PHONE, colorScheme: "dark" });
	const shed = await w.project("Shed", "work");
	await w.open(await w.session(shed, "roof"));
	await shows("ann-work", "own");
	assert.equal(await w.browser.evaluate("document.documentElement.scrollWidth"), PHONE.width);
	await shot("phone-dark");
	await pick("ann-home");
	await shows("ann-home", "other");
	await w.browser.evaluate(
		`document.querySelector("[data-github-account-login]").textContent = "ann-with-a-rather-long-name"`,
	);
	assert.equal(await w.browser.evaluate("document.documentElement.scrollWidth"), PHONE.width);
	await shot("phone-long");
	await clean();
});
