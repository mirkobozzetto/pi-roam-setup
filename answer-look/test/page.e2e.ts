import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { DESKTOP } from "@earendil-works/pi-roam/v1/testing";
import { type World, world } from "../../session-tabs/test/world.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
let w: World;
let model: Server | undefined;

afterEach(async () => {
	await w?.close();
	model?.closeAllConnections();
	model?.close();
	model = undefined;
});

const ANSWER = `The gate is sanded and the paint is ordered. It arrives tomorrow morning, with the brushes and the oil for the two hinges.

- It needs two coats, a day apart
- The latch comes off first

## What is left

The wood took the oil well: nothing to sand again. One post near the pond leans a little, and can wait until spring.

- **Before**: the gate scrapes the ground when it rains.
- **After**: it swings free, and the latch closes by itself.

| Step | Day |
| --- | --- |
| First coat | Monday |
| Second coat | Tuesday |

\`\`\`sh
paint --coats 2 --colour green gate
\`\`\`

## Your turn

Tell me the colour, and the order goes out tonight.`;

const LONG = "to do before the rain comes back and the hinges start to rust, since the oil needs two dry days to set";
const LAST = "goes out tonight";
const ANSWERED = `document.querySelector("[data-transcript-markdown]")?.textContent.includes(${JSON.stringify(LAST)})`;

for (const colorScheme of ["light", "dark"] as const)
	it(`sets an answer as a document, ${colorScheme}`, async () => {
		w = await world({ plugins: [ROOT], colorScheme, viewport: { ...DESKTOP, height: 1000 } });
		const { browser } = w;
		const project = await w.project("Garden");
		const gate = await w.session(project, "gate");
		await w.run(project, gate, { said: "Where do we stand?", script: [ANSWER], seen: LAST, account: "anthropic" });
		await w.open(gate);
		await browser.wait(ANSWERED);
		await browser.evaluate("document.fonts.ready.then(() => true)");
		const seen = await browser.evaluate<Record<string, { width: number; size: number; color: string; rule: string }>>(
			`(() => {
				const root = document.querySelector("[data-transcript-markdown] > *");
				const look = (e) => {
					const { fontSize, color, borderTopStyle: rule } = getComputedStyle(e);
					return { width: e.getBoundingClientRect().width, size: Number.parseFloat(fontSize), color, rule };
				};
				const one = (selector) => look(root.querySelector(selector));
				return { all: look(root), title: one("h3"), text: one("p"), list: one("ul"), strong: one("strong"),
					cell: one("td"), table: one("table"), code: one("[data-code-snippet]") };
			})()`,
		);
		const { all, title, text, list, strong, cell, table, code } = seen;
		assert.equal(title!.rule, "solid");
		assert.ok(title!.size > text!.size);
		assert.equal(text!.color, cell!.color);
		assert.notEqual(text!.color, title!.color);
		assert.equal(strong!.color, title!.color);
		assert.ok(text!.width < all!.width - 40 && list!.width < all!.width - 40, JSON.stringify(seen));
		for (const whole of [title, table, code]) assert.equal(whole!.width, all!.width);
		await browser.screenshot(join(process.env.SHOTS_DIR ?? "/tmp", "answer-look", `${colorScheme}.png`));
		assert.deepEqual(browser.errors, []);
	});

/** A model server of this machine that writes `answer` a few letters at a time, as Anthropic's API does. */
async function slowModel(answer: string): Promise<string> {
	model = createServer(async (request, response) => {
		request.resume();
		response.writeHead(200, { "content-type": "text/event-stream" });
		const send = (type: string, data: object) =>
			response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
		const usage = { input_tokens: 1, output_tokens: 1 };
		const message = {
			id: "m",
			type: "message",
			role: "assistant",
			model: "m",
			content: [],
			stop_reason: null,
			usage,
		};
		send("message_start", { message });
		send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
		for (const text of answer.match(/[\s\S]{1,5}/g) ?? []) {
			send("content_block_delta", { index: 0, delta: { type: "text_delta", text } });
			await sleep(20);
		}
		send("content_block_stop", { index: 0 });
		send("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage });
		send("message_stop", {});
		response.end();
	});
	await new Promise<void>((done) => model!.listen(0, "127.0.0.1", done));
	return `http://127.0.0.1:${(model.address() as AddressInfo).port}`;
}

/**
 * Notes, at each frame, where each word of the answer stands in it, and in `window.moved` each word that left its place.
 * A block's last three words are let go while it grows: the word being written may still wrap, and Pi keeps the last two
 * together. A table's words are let go too: its columns find their width as its cells come, with or without this plugin.
 */
const WATCH = `(() => {
	const places = new Map();
	window.moved = [];
	window.frames = 0;
	const look = () => {
		requestAnimationFrame(look);
		const root = document.querySelector("[data-transcript-markdown] > *");
		if (root === null) return;
		window.frames++;
		const from = root.getBoundingClientRect();
		[...root.children].forEach((block, at) => {
			if (block.querySelector("table") !== null || block.tagName === "TABLE") return;
			const words = [];
			const texts = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
			for (let text = texts.nextNode(); text !== null; text = texts.nextNode())
				for (const word of text.data.matchAll(/\\S+/g)) {
					const range = document.createRange();
					range.setStart(text, word.index);
					range.setEnd(text, word.index + 1);
					const box = range.getBoundingClientRect();
					words.push([word[0], box.left - from.left, box.top - from.top]);
				}
			words.slice(0, at === root.children.length - 1 ? -3 : undefined).forEach(([word, x, y], index) => {
				const key = at + "/" + block.tagName + "/" + index + "/" + word;
				const was = places.get(key);
				places.set(key, [x, y]);
				if (was !== undefined && Math.hypot(x - was[0], y - was[1]) > 1) window.moved.push([key, was, [x, y]]);
			});
		});
		window.watched = places.size;
	};
	look();
})()`;

it("keeps each written word in its place while the answer is written", async () => {
	// A title and a paragraph of several lines: where a "balanced" or "pretty" wrap would move the lines.
	const written = ANSWER.replace("What is left", `What is left ${LONG}`).replace(
		"The wood",
		`${LONG} ${LONG} ${LONG} The wood`,
	);
	w = await world({ plugins: [ROOT] });
	const { browser } = w;
	const baseUrl = await slowModel(written);
	await writeFile(
		join(w.server.dataDir, "models.json"),
		JSON.stringify({ providers: { anthropic: { apiKey: "made-up", baseUrl } } }),
	);
	const project = await w.project("Garden");
	const gate = await w.session(project, "gate", "anthropic");
	await w.open(gate);
	await browser.wait(`document.querySelector("[data-composer] [contenteditable], [data-composer] textarea") !== null`);
	await browser.evaluate("document.fonts.ready.then(() => true)");
	await browser.evaluate(WATCH);
	await browser.type("[data-composer] [contenteditable], [data-composer] textarea", "Where do we stand?");
	await browser.enter();
	await browser.wait(ANSWERED);
	// Past its end too: what was being written is now done.
	await sleep(1000);
	const { frames, watched, moved } = await browser.evaluate<{ frames: number; watched: number; moved: unknown[] }>(
		"({ frames, watched, moved })",
	);
	assert.ok(frames > 50 && watched > 60, `${frames} frames, ${watched} words`);
	console.log(`${frames} frames, ${watched} words, ${moved.length} moved`);
	assert.deepEqual(moved, []);
	assert.deepEqual(browser.errors, []);
});
