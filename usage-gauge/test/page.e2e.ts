// The gauge in the whole app, in a throwaway Pi whose Claude accounts and Anthropic's answers are made up.
import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { SHOTS, type World, world } from "./world.ts";

let w: World;

afterEach(async () => {
	await w?.close();
});

const GAUGE = "[data-usage-gauge]";
const DETAIL = "[data-usage-gauge-detail]";
const SWITCH = "[data-account-switch-trigger]";
const HOUR = 3_600_000;

const answer = (session: number, week: number) => () =>
	Response.json({
		five_hour: { utilization: session, resets_at: new Date(Date.now() + 2 * HOUR).toISOString() },
		seven_day: { utilization: week, resets_at: new Date(Date.now() + 70 * HOUR).toISOString() },
		seven_day_opus: null,
	});

const shot = (name: string) => w.browser.screenshot(join(SHOTS, `${name}.png`));
const says = (text: string) => w.browser.wait(`document.querySelector("${GAUGE}")?.textContent.includes("${text}")`);
const level = () => w.browser.evaluate(`document.querySelector("${GAUGE} [data-semantic]")?.dataset.semantic`);

async function use(name: string) {
	const { browser } = w;
	await browser.click(SWITCH);
	await browser.settled("[data-account-switch-accounts]");
	await browser.click(`[data-account-switch-account="${name}"]`);
	await browser.wait(`document.querySelector("${SWITCH}")?.textContent === "${name}"`);
}

/** Nothing stays for the time a gauge would take to show. */
async function noGauge() {
	await w.browser.wait(`document.querySelector("${GAUGE}") === null`);
	await new Promise((done) => setTimeout(done, 1500));
	assert.equal(await w.browser.evaluate(`document.querySelector("${GAUGE}") === null`), true);
}

async function hover() {
	const { x, y, width, height } = await w.browser.box(GAUGE);
	await w.browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: x + width / 2, y: y + height / 2 });
	await w.browser.settled(DETAIL);
}

/** Nothing went wrong that a person, the browser's console or the server's log would show, and no token got out. */
async function clean() {
	const { browser, server } = w;
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
	assert.deepEqual(server.pageErrors, []);
	assert.doesNotMatch(await browser.evaluate<string>("document.documentElement.outerHTML"), /secret-/);
	assert.doesNotMatch(browser.console.join("\n"), /secret-/);
}

it("follows the session's account, and shows nothing for another provider or after an error", async () => {
	w = await world({
		colorScheme: "light",
		answers: {
			"Claude Home": answer(42, 18),
			"Claude Work": answer(91, 63),
			"Claude Old": () => new Response("secret-body", { status: 500 }),
		},
	});
	await w.open();
	await says("42%");
	await hover();
	const account = (name: string) => `[data-usage-gauge-account="${name}"]`;
	await w.browser.wait(`document.querySelectorAll("[data-usage-gauge-account]").length === 2`);
	assert.match(await w.browser.text(account("Claude Home")), /in use.*5 hours.*42%.*Starts again.*Week.*18%/s);
	assert.match(await w.browser.text(account("Claude Work")), /5 hours.*91%.*Week.*63%/s);
	await shot("home-light");
	await use("Claude Work");
	await says("91%");
	await use("Other");
	await noGauge();
	await shot("other-light");
	await use("Claude Old");
	await noGauge();
	await use("Claude Home");
	await says("42%");
	// Seen again, and by another load of the page: no account is asked for twice.
	await w.browser.reload();
	await says("42%");
	assert.deepEqual([...w.asked].sort(), ["Claude Home", "Claude Old", "Claude Work"]);
	await clean();
});

it("warns near the end, dark", async () => {
	w = await world({ colorScheme: "dark", answers: { "Claude Work": answer(91, 63) } });
	await w.open();
	await says("91%");
	assert.equal(await level(), "warning");
	await hover();
	await shot("work-dark");
	await clean();
});

it("shows the week once it is the one that runs out", async () => {
	w = await world({ colorScheme: "light", answers: { "Claude Home": answer(12, 88) } });
	await w.open();
	await says("7d 88%");
	await clean();
});
