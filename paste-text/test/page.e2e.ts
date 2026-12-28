import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { type World, world } from "../../chat-images/test/world.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
let w: World;

afterEach(async () => {
	await w?.close();
});

const text = (lines: number) => Array.from({ length: lines }, (_, at) => `line ${at + 1}`).join("\n");

async function paste(text: string) {
	await w.browser.click("[data-message]");
	await w.browser.evaluate(`(() => {
		const data = new DataTransfer();
		data.setData("text/plain", ${JSON.stringify(text)});
		document.querySelector("[data-message]").dispatchEvent(
			new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
	})()`);
}

const field = () => w.browser.evaluate<string>(`document.querySelector("[data-message]").innerText`);

it("shows a long pasted text in the field, keeps a huge one as a chip, and sends it once", async () => {
	w = await world({ plugins: [ROOT] });
	const { browser, server } = w;
	await w.open();
	await paste(text(20));
	await browser.wait(`document.querySelector("[data-message]").innerText.includes("line 20")`);
	assert.match(await field(), /line 1\n+line 2\n/);
	await browser.enter();
	await browser.wait(`document.querySelector("[data-transcript-user]")?.innerText.includes("line 20")`);
	await paste(text(400));
	await browser.wait(`document.querySelector("[data-message]").innerText.includes("400")`);
	assert.doesNotMatch(await field(), /line 2/);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.pageErrors, []);
});

it("without the plugin Pi shows a chip", async () => {
	w = await world({ plugins: [] });
	await w.open();
	await paste(text(20));
	await w.browser.wait(`document.querySelector("[data-message]").innerText.includes("20")`);
	assert.doesNotMatch(await field(), /line 2/);
});
