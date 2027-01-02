// The folders of a made-up home on a real disk: what is found, and what can't be read.
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { FolderIndex, isSameFolder, placeFolder } from "../folders.ts";

let home = "";
const at = (path: string) => join(home, path);
const FOLDERS =
	"code/garden/seeds code/garden/node_modules/garden archive/garden notes Library/garden Pictures/garden .tools/garden";

beforeEach(() => {
	home = realpathSync(mkdtempSync(join(tmpdir(), "folders-")));
	for (const folder of FOLDERS.split(" ")) mkdirSync(at(folder), { recursive: true });
	writeFileSync(at("code/garden.txt"), "");
});

afterEach(() => {
	chmodSync(at("notes"), 0o700);
	rmSync(home, { recursive: true });
});

it("finds folders below the home one, the archives last, never files, tools' or the system's", async () => {
	const index = new FolderIndex(home);
	const { folders, looking } = await index.find("garden", []);
	assert.deepEqual([folders, looking], [["archive/garden", "code/garden", "code/garden/seeds"].map(at), false]);
	assert.deepEqual((await index.find("", [])).folders, [
		home,
		...["archive", "code", "notes", "Pictures", "code/garden", "code/garden/seeds", "archive/garden"].map(at),
	]);
});

it("searches the folders it is given too, wherever they are", async () => {
	mkdirSync(at(".tools/garden/shed"));
	const { folders } = await new FolderIndex(home).find(".tools shed", [at(".tools/garden")]);
	assert.deepEqual(folders, [at(".tools/garden/shed")]);
});

it("ends on links that go round, and looks into each folder once", async () => {
	symlinkSync(home, at("code/round"));
	symlinkSync(at("nowhere"), at("code/broken"));
	symlinkSync(at("code/garden"), at("a-link"));
	const { folders } = await new FolderIndex(home).find("seeds", []);
	assert.deepEqual(folders, [at("code/garden/seeds")]);
});

it("lists a typed folder, itself first, a link to a folder among its own", async () => {
	symlinkSync(at("notes"), at("code/linked"));
	const index = new FolderIndex(home);
	assert.deepEqual((await index.find("~/code/", [])).folders, ["code", "code/garden", "code/linked"].map(at));
	assert.deepEqual((await index.find("~/code/li", [])).folders, [at("code/linked")]);
	assert.deepEqual((await index.find("~/.t", [])).folders, [at(".tools")]);
	assert.equal((await index.find("~/nowhere/", [])).problem, "gone");
	assert.equal((await index.find("~/code/garden.txt/", [])).problem, "file");
});

it("says why a folder can't be opened", async () => {
	chmodSync(at("notes"), 0);
	assert.deepEqual(await placeFolder(at("notes")), { problem: "closed" });
	assert.equal((await new FolderIndex(home).find("~/notes/", [])).problem, "closed");
	assert.deepEqual(await placeFolder(at("nowhere")), { problem: "gone" });
	assert.deepEqual(await placeFolder(at("code/garden.txt")), { problem: "file" });
});

it("knows a folder behind a link", async () => {
	symlinkSync(at("code/garden"), at("plot"));
	assert.deepEqual(await placeFolder(at("plot")), { folder: at("code/garden") });
	assert.ok(await isSameFolder(at("plot"), at("code/garden")));
	assert.ok(!(await isSameFolder(at("plot"), at("code"))));
	assert.ok(!(await isSameFolder(at("nowhere"), at("code"))));
});
