// Real commands: started, ended, stopped with all they started, stopped at their limit, picked up after a restart.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, it } from "node:test";
import { type Ended, Scripts, type Start } from "../scripts.ts";

const root = mkdtempSync(join(tmpdir(), "scripts-"));
after(() => rmSync(root, { recursive: true, force: true }));

let ends: Ended[] = [];
let scripts: Scripts | undefined;
let folder = "";
const open = () => {
	scripts = new Scripts(folder, (ended) => ends.push(ended));
	return scripts;
};
const fresh = () => {
	folder = mkdtempSync(join(root, "runs-"));
	ends = [];
	return open();
};
afterEach(() => {
	for (const { id } of scripts?.list() ?? []) scripts?.stop(id);
	scripts?.close();
});

const start = (command: string, seconds = 60): Start => ({
	title: "A script",
	command,
	folder: root,
	seconds,
	about: { kind: "session", session: "s" },
});
const within = async (what: () => boolean, ms = 10_000) => {
	const until = Date.now() + ms;
	while (!what()) {
		assert.ok(Date.now() < until, "in time");
		await new Promise((done) => setTimeout(done, 50));
	}
};
const alive = (mark: string) => {
	try {
		return execFileSync("pgrep", ["-f", mark], { encoding: "utf8" }).trim() !== "";
	} catch {
		return false;
	}
};

it("runs a command where it is told, and tells its end, its code and what it printed", async () => {
	const runs = fresh();
	const { id } = runs.start(start("pwd; echo wrong >&2; exit 3"));
	assert.deepEqual(
		runs.list().map((each) => each.id),
		[id],
	);
	await within(() => ends.length === 1);
	assert.deepEqual(ends[0]?.end, { kind: "ended", code: 3 });
	assert.equal(ends[0]?.script.id, id);
	assert.match(ends[0]!.printed, /scripts-.*\nwrong\n$/s);
	assert.match(readFileSync(ends[0]!.log, "utf8"), /wrong/);
	assert.deepEqual(runs.list(), []);
});

it("refuses a folder that is not there", () => {
	const runs = fresh();
	assert.throws(() => runs.start({ ...start("true"), folder: join(root, "nowhere") }), /no folder/);
	assert.deepEqual(runs.list(), []);
});

it("stops one with all it started, also one that will not hear it", async () => {
	const runs = fresh();
	const { id } = runs.start(start("trap '' TERM; sleep 61.01 & sleep 61.02"));
	await within(() => alive("sleep 61.01") && alive("sleep 61.02"));
	assert.equal(runs.stop(id), true);
	await within(() => ends.length === 1);
	assert.deepEqual(ends[0]?.end, { kind: "stopped" });
	assert.equal(alive("sleep 61.0[12]"), false);
	assert.equal(runs.stop(id), false);
});

it("stops one at its limit, with no Pi to look at it", async () => {
	const runs = fresh();
	runs.start(start("sleep 62.01", 1));
	await within(() => alive("sleep 62.01"));
	runs.close();
	await within(() => !alive("sleep 62.01"));
	open();
	await within(() => ends.length === 1);
	assert.deepEqual(ends[0]?.end, { kind: "late" });
});

it("leaves nothing running behind a command that ended", async () => {
	const runs = fresh();
	runs.start(start("sleep 63.01 & echo done"));
	await within(() => ends.length === 1);
	assert.deepEqual(ends[0]?.end, { kind: "ended", code: 0 });
	assert.equal(alive("sleep 63.01"), false);
});

it("picks up what still runs after a restart, tells once what ended meanwhile, and never a machine's other program", async () => {
	const first = fresh();
	const { id } = first.start(start("sleep 64.01"));
	const quick = first.start(start("exit 5"));
	await within(() => alive("sleep 64.01"));
	first.close();
	await new Promise((done) => setTimeout(done, 300));
	const second = open();
	assert.deepEqual(
		second.list().map((each) => each.id),
		[id],
	);
	assert.deepEqual(
		ends.map(({ script, end }) => [script.id, end]),
		[[quick.id, { kind: "ended", code: 5 }]],
	);
	second.stop(id);
	await within(() => ends.length === 2);
	second.close();
	open();
	assert.equal(ends.length, 2);
});

it("a script lost with its machine is told as lost", async () => {
	const runs = fresh();
	const { id } = runs.start(start("sleep 65.01"));
	await within(() => alive("sleep 65.01"));
	runs.close();
	const group = Number(readFileSync(join(folder, id, "group"), "utf8"));
	process.kill(-group, "SIGKILL");
	open();
	await within(() => ends.length === 1);
	assert.deepEqual(ends[0]?.end, { kind: "lost" });
});
