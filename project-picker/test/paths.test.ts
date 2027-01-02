// What a typed text finds, on made-up folders.
import assert from "node:assert/strict";
import { it } from "node:test";
import { completing, completionOf, search, shownPath, typedPath } from "../paths.ts";

const HOME = "/home/ann";
const FOLDERS = [
	"",
	"/code",
	"/code/garden",
	"/code/garden/seeds",
	"/code/garden-gate",
	"/code/old-garden",
	"/code/web-shop",
	"/code/.cache/garden",
	"/notes/Été",
	"/notes/2026 taxes",
].map((path) => HOME + path);
const found = (text: string, limit = 60) => search(FOLDERS, text, HOME, limit).map((path) => shownPath(path, HOME));

it("finds a part of a name, the folder of that very name first", () => {
	assert.deepEqual(found("garden"), [
		"~/code/garden",
		"~/code/garden-gate",
		"~/code/garden/seeds",
		"~/code/old-garden",
	]);
	assert.deepEqual(found("GARDEN", 2), ["~/code/garden", "~/code/garden-gate"]);
});

it("finds a name with letters missing, after those that have them all", () => {
	assert.deepEqual(found("grdn"), ["~/code/garden", "~/code/garden-gate", "~/code/garden/seeds", "~/code/old-garden"]);
	assert.deepEqual(found("wbshp"), ["~/code/web-shop"]);
	assert.deepEqual(search(["/a/gate", "/a/gxaxte"], "gate", HOME, 9), ["/a/gate", "/a/gxaxte"]);
});

it("doesn't put letters of two folders together, nor guess from two letters", () => {
	assert.deepEqual(found("codseeds"), []);
	assert.deepEqual(found("wp"), []);
});

it("finds words in any order, a parent's too", () => {
	assert.deepEqual(found("gate garden"), ["~/code/garden-gate"]);
	assert.deepEqual(found("seeds code"), ["~/code/garden/seeds"]);
	assert.deepEqual(found("shop garden"), []);
});

it("finds an accent typed or not, however the disk spells it", () => {
	for (const typed of ["ete", "été"]) assert.equal(found(typed)[0], "~/notes/Été");
	const apart = `${HOME}/notes/Été`.normalize("NFD");
	assert.deepEqual(search([apart], "Été", HOME, 9), [apart]);
});

it("shows a hidden folder only once a dot is typed", () => {
	assert.ok(!found("garden").includes("~/code/.cache/garden"));
	assert.deepEqual(found(".cache"), ["~/code/.cache/garden"]);
	assert.deepEqual(completing([".cache", "code"], ""), ["code"]);
	assert.deepEqual(completing([".cache", "code"], ".c"), [".cache"]);
});

it("keeps each folder once, and only the best ones", () => {
	assert.deepEqual(search([...FOLDERS, ...FOLDERS], "web", HOME, 9), [`${HOME}/code/web-shop`]);
	assert.equal(found("code", 3).length, 3);
});

it("reads a typed path, and leaves words alone", () => {
	assert.equal(typedPath("~", HOME), HOME);
	assert.equal(typedPath(" ~//code/ ", HOME), `${HOME}/code`);
	assert.equal(typedPath("/", HOME), "/");
	assert.equal(typedPath("~/code/../notes", HOME), `${HOME}/code/../notes`);
	assert.equal(typedPath("garden", HOME), undefined);
	assert.equal(typedPath("~ann", HOME), undefined);
});

it("completes a path from the folder it is in", () => {
	assert.deepEqual(completionOf("~/co", HOME), { folder: HOME, start: "co" });
	assert.deepEqual(completionOf("~/code/", HOME), { folder: `${HOME}/code`, start: "" });
	assert.deepEqual(completionOf("~", HOME), { folder: HOME, start: "" });
	assert.deepEqual(completionOf("/et", HOME), { folder: "/", start: "et" });
	assert.deepEqual(completionOf("~/code/..", HOME), { folder: `${HOME}/code/..`, start: "" });
	assert.equal(completionOf("garden gate", HOME), undefined);
	assert.deepEqual(completing(["garden-gate", "Garden", "old-garden"], "garden"), ["Garden", "garden-gate"]);
	assert.deepEqual(completing(["Été", "notes"], "ete"), ["Été"]);
});

it("says a path from the home folder, and only that one", () => {
	assert.equal(shownPath(HOME, HOME), "~");
	assert.equal(shownPath(`${HOME}a/code`, HOME), `${HOME}a/code`);
});
