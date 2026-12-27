// Each kind of private value, planted in a repository of its own, is refused; also once removed by a later commit.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("./check-private.mjs", import.meta.url));
// Cut in two, so that this file passes the check itself.
const PATH = ["/Users", "somebody/notes"].join("/");
const NAME = "Fernhollow";
let folder;
let repo;
let list;

// Without the person's own configuration, hooks among it.
const ALONE = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };
const AS_ANN = ["-c", "user.name=Ann", "-c", "user.email=ann@example.com"];
const git = (...args) => execFileSync("git", [...AS_ANN, ...args], { cwd: repo, env: ALONE });
const put = (file, text) => {
	mkdirSync(dirname(join(repo, file)), { recursive: true });
	writeFileSync(join(repo, file), text);
};
const commit = (message) => {
	git("add", "-A");
	git("commit", "-q", "--allow-empty", "-m", message);
};
const check = (...args) => {
	const env = { ...process.env, CI: "", PRIVATE_NAMES: list };
	const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT, ...args], {
		cwd: repo,
		env,
		encoding: "utf8",
	});
	return { status, said: stdout + stderr };
};

beforeEach(() => {
	folder = mkdtempSync(join(tmpdir(), "check-private-"));
	repo = join(folder, "repo");
	list = join(folder, "names.txt");
	mkdirSync(repo);
	writeFileSync(list, `# made up\n\n${NAME}\n`);
	git("init", "-q");
	put("a.md", "In /Users/ann/garden and ~/garden, all is well.\n");
	commit("first");
});

afterEach(() => rmSync(folder, { recursive: true }));

test("passes a clean repository", () => {
	assert.equal(check("--names").status, 0);
});

test("refuses a personal path, in a file not committed yet, then in the history alone", () => {
	put("b.md", `one\nsee ${PATH}\n`);
	assert.match(check().said, /personal path: b\.md:2\n/);
	commit("second");
	rmSync(join(repo, "b.md"));
	commit("third");
	const { status, said } = check();
	assert.equal(status, 1);
	assert.match(said, /personal path: b\.md:2 \(history, [0-9a-f]{10}\)/);
});

test("refuses a listed name in any case, in a text, a file's name and a message, and never repeats it", () => {
	put("c.txt", `for ${NAME.toUpperCase()}'s shop\n`);
	put(`docs/${NAME.toLowerCase()}.txt`, "nothing\n");
	commit(`for ${NAME}`);
	const { status, said } = check("--names");
	assert.equal(status, 1);
	assert.match(said, /listed name 1: c\.txt:1/);
	assert.match(said, /listed name 1: a file's name/);
	assert.match(said, /listed name 1: a commit's message or author/);
	assert.ok(!said.toLowerCase().includes(NAME.toLowerCase()));
});

test("refuses to pass without the list when it is asked for, and says so when it is not", () => {
	list = join(folder, "gone.txt");
	assert.equal(check("--names").status, 1);
	const { status, said } = check();
	assert.equal(status, 0);
	assert.match(said, /names: not checked/);
});
