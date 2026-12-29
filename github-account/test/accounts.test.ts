// Which account a folder has, and what an account gives a command.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { accountsOf, signedIn, type Variables } from "../accounts.ts";
import { Environment } from "../environment.ts";
import { HOSTS, machine, write } from "./fakes.ts";

const made = async (options: Parameters<typeof machine>[1] = {}) => {
	const { root, env } = await machine(await mkdtemp(join(tmpdir(), "github-account-")), options);
	const accounts = await accountsOf({ home: root, env: { ...env, GH_TOKEN: "made-up-pi", SHED_KEY: "made-up-pi" } });
	const named = (name: string) => accounts.all.find((each) => each.name === name)!;
	return { root, env, accounts, named, of: async (folder: string) => (await accounts.of(join(root, folder)))?.name };
};
const include = (root: string) => join(root, "session.gitconfig");
/** What a program started with `variables` prints. */
const prints = (env: NodeJS.ProcessEnv, variables: Variables, ...command: [string, ...string[]]) => {
	const its = { ...env };
	new Environment(its).put(variables);
	return execFileSync(command[0], command.slice(1), { env: its, encoding: "utf8" }).trim();
};

describe("a folder's account", () => {
	it("is the nearest .hop's, else the machine's", async () => {
		const { root, of } = await made();
		await write(join(root, "code/.hop"), "work\n");
		await write(join(root, "code/own/.hop"), "home\n");
		await mkdir(join(root, "code/own/deep"), { recursive: true });
		await mkdir(join(root, "code/shed"), { recursive: true });
		assert.equal(await of("code/shed"), "work");
		assert.equal(await of("code/own/deep"), "home");
		assert.equal(await of("elsewhere"), "home");
	});

	it("is the machine's where .hop names an account hop has no profile for", async () => {
		const { root, of } = await made();
		await write(join(root, "code/.hop"), "someone\n");
		assert.equal(await of("code"), "home");
	});

	it("is its main repository's in a git worktree kept elsewhere", async () => {
		const { root, env, of } = await made();
		await write(join(root, "code/.hop"), "work\n");
		const git = (...args: string[]) =>
			execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], {
				env: { ...env, HOME: root, GIT_CONFIG_NOSYSTEM: "1" },
				stdio: "ignore",
			});
		git("init", join(root, "code/repo"));
		git("-C", join(root, "code/repo"), "commit", "--allow-empty", "-m", "init");
		git("-C", join(root, "code/repo"), "worktree", "add", join(root, "trees/one"));
		await mkdir(join(root, "trees/one/src"));
		assert.equal(await of("trees/one/src"), "work");
	});
});

describe("an account's variables", () => {
	it("bring its token, its secrets and its git settings, and none of the other's", async () => {
		const { root, env, accounts, named } = await made();
		const pis = { ...env, SHED_KEY: "made-up-pi" };
		const work = await accounts.variables(named("work"), include(root));
		assert.equal(prints(pis, work, "sh", "-c", "echo $GH_TOKEN $GARDEN_KEY $SHED_KEY"), "made-up-work work-key shed");
		assert.equal(prints(pis, work, "git", "config", "user.email"), "ann@work.example");
		assert.equal(prints(pis, work, "sh", "-c", "echo $HOP_GH_ACCOUNT $HOP_GH_USER"), "work ann-work");
		const home = await accounts.variables(named("home"), include(root));
		assert.equal(prints(pis, home, "sh", "-c", 'echo "$GARDEN_KEY|$SHED_KEY"'), "home's $1 key|");
	});

	it("never leave gh to its own account where the one in use isn't signed in", async () => {
		const { root, accounts, named } = await made({ profiles: ["home", "old"] });
		const token = (await accounts.variables(named("old"), include(root))).get("GH_TOKEN");
		assert.equal(token, "not-signed-in-to-gh-as-ann-old");
	});
});

describe("without hop", () => {
	it("the accounts are those gh is signed in to on github.com", async () => {
		const { root, accounts, named } = await made({ profiles: [] });
		assert.deepEqual(
			accounts.all.map(({ login }) => login),
			["ann-home", "ann-work", "1234"],
		);
		assert.equal((await accounts.of(root))?.login, "ann-work");
		assert.deepEqual(
			[...(await accounts.variables(named("ann-home"), include(root)))],
			[["GH_TOKEN", "made-up-home"]],
		);
	});

	it("reads another host's, and nothing in a file that isn't gh's", () => {
		assert.deepEqual(signedIn(HOSTS, "git.example.com"), { logins: ["ann-elsewhere"], active: "ann-elsewhere" });
		assert.deepEqual(signedIn("# nothing\n", "github.com"), { logins: [], active: "" });
	});
});

describe("the environment", () => {
	it("gives back what was there, and keeps nothing of the account that left", () => {
		const env: NodeJS.ProcessEnv = { KEPT: "pi", GONE: "pi" };
		const environment = new Environment(env);
		environment.put(
			new Map([
				["KEPT", "work"],
				["GONE", undefined],
				["NEW", "work"],
			]),
		);
		assert.deepEqual(env, { KEPT: "work", NEW: "work" });
		assert.deepEqual(environment.before, { KEPT: "pi", GONE: "pi", NEW: undefined });
		environment.put(new Map([["KEPT", "home"]]));
		assert.deepEqual(env, { KEPT: "home", GONE: "pi" });
		environment.put(new Map());
		assert.deepEqual(env, { KEPT: "pi", GONE: "pi" });
	});
});
