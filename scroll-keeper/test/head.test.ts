import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { HEAD_SCRIPT } from "../head.ts";

/** What a browser answers after the head script: `webkit` knows WebKit's font, and every browser here says yes. */
function browser(webkit: boolean) {
	const CSS = { supports: (...asked: string[]) => asked[0] !== "font" || webkit };
	runInNewContext(HEAD_SCRIPT, { CSS });
	return CSS;
}

test("in WebKit, only the question about scroll anchoring is answered no", () => {
	const css = browser(true);
	assert.equal(css.supports("overflow-anchor", "auto"), false);
	assert.equal(css.supports("font", "-apple-system-body"), true);
	assert.equal(css.supports("(display: grid)"), true);
});

test("elsewhere nothing changes", () => {
	assert.equal(browser(false).supports("overflow-anchor", "auto"), true);
});
