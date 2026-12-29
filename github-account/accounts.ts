// The GitHub accounts of this machine and what a shell needs to be one of them. With hop, an account is a profile, a
// folder says its own in a `.hop` file, and an account brings its git settings, SSH key, gh token and secrets: what
// hop's shell file sets for a terminal. Without hop, the accounts are those gh is signed in to, and gh alone follows.
//
// A token or a secret only ever goes from hop or gh into the variables given back: what a program printed never
// reaches an error or a log.

import { execFile } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";

/** Where the accounts are looked for: the home folder, and the environment as Pi started with it. */
export type Machine = { readonly home: string; readonly env: NodeJS.ProcessEnv };

/** `name`: hop's profile, or the login itself with gh alone. */
export type Account = { readonly name: string; readonly login: string };

/** Variables to set; `undefined` takes one away. */
export type Variables = ReadonlyMap<string, string | undefined>;

/** What gives the accounts of one machine, read anew at each look. */
export type Accounts = {
	readonly all: readonly Account[];
	/** The account of `folder`: its own, else the machine's (`undefined`: neither). */
	of(folder: string): Promise<Account | undefined>;
	/** What a command needs to work as `account`. `include`: a file written for hop's own commands. */
	variables(account: Account, include: string): Promise<Variables>;
};

const TIMEOUT_MS = 10_000;
const run = promisify(execFile);

/** What `program` prints, `""` when it fails: why isn't told, an error's text may repeat what it printed. */
async function printed(program: string, args: readonly string[], env: NodeJS.ProcessEnv): Promise<string> {
	try {
		return (await run(program, args, { env, timeout: TIMEOUT_MS, maxBuffer: 2 ** 22 })).stdout;
	} catch {
		return "";
	}
}

const read = (path: string) => readFile(path, "utf8").catch(() => "");
const firstLine = (text: string) => (text.split("\n", 1)[0] ?? "").trim();

export async function accountsOf(machine: Machine): Promise<Accounts> {
	const { home, env } = machine;
	const host = env.HOP_GH_HOST || "github.com";
	const profiles = env.HOP_PROFILES || join(home, ".config/hop");
	// The programs as a terminal finds them: an app starts with a shorter PATH. No token of Pi's own reaches them.
	const PATH = [env.PATH, join(home, ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin"].filter(Boolean).join(":");
	const clean = { ...env, PATH, GH_TOKEN: undefined, GITHUB_TOKEN: undefined };
	const setting = async (file: string, ...args: string[]) =>
		(await printed("git", ["config", "-f", file, ...args], clean)).trim();
	const token = async (login: string) =>
		(await printed("gh", ["auth", "token", "-h", host, "-u", login], clean)).trim() ||
		// Said wrong rather than left out: gh would go on as whichever account is its own.
		`not-signed-in-to-gh-as-${login}`;

	const names = (await readdir(profiles).catch(() => []))
		.filter((file) => file.endsWith(".gitconfig"))
		.map((file) => file.slice(0, -".gitconfig".length))
		.sort();
	if (names.length === 0) {
		const folder = env.GH_CONFIG_DIR || join(env.XDG_CONFIG_HOME || join(home, ".config"), "gh");
		const { logins, active } = signedIn(await read(join(folder, "hosts.yml")), host);
		const all = logins.map((login) => ({ name: login, login }));
		return {
			all,
			of: async () => all.find(({ login }) => login === active),
			variables: async ({ login }) => new Map([["GH_TOKEN", await token(login)]]),
		};
	}

	const profile = (name: string) => join(profiles, `${name}.gitconfig`);
	const all = await Promise.all(
		names.map(async (name) => ({ name, login: (await setting(profile(name), "github.user")) || name })),
	);
	return {
		all,
		of: async (folder) => {
			const own = await hopOf(folder);
			const active = async () => {
				const included = await setting(join(home, ".gitconfig-active"), "include.path");
				return all.find(({ name }) => included.endsWith(`/${name}.gitconfig`));
			};
			// As in a terminal: an account hop has no profile for leaves the machine's.
			return all.find(({ name }) => name === own) ?? (await active());
		},
		variables: async ({ name, login }, include) => {
			await setting(include, "include.path", profile(name));
			const declared = await Promise.all(names.map((each) => setting(profile(each), "--get-all", "env.var")));
			const secrets = [...new Set(declared.flatMap((each) => each.split("\n")))].filter((each) =>
				VARIABLE.test(each),
			);
			const given = await secretsOf(secrets, { ...clean, HOP_ACTIVE: include });
			return new Map<string, string | undefined>([
				// Every profile's names, those this account has no value for too: none stays from another account.
				...secrets.map((each) => [each, given.get(each)] as const),
				["GIT_CONFIG_COUNT", "1"],
				["GIT_CONFIG_KEY_0", "include.path"],
				["GIT_CONFIG_VALUE_0", profile(name)],
				["HOP_ACTIVE", include],
				["HOP_GH_ACCOUNT", name],
				["HOP_GH_USER", login],
				["GH_TOKEN", await token(login)],
			]);
		},
	};
}

const VARIABLE = /^[A-Z_][A-Z0-9_]*$/;

/** The values `hop env` exports of `names`, read back from a shell that took them: it writes them for a shell. */
async function secretsOf(names: readonly string[], env: NodeJS.ProcessEnv): Promise<ReadonlyMap<string, string>> {
	if (names.length === 0) return new Map();
	const script = `eval "$(hop env)"; for name; do [ -z "\${!name+x}" ] || printf '%s=%s\\0' "$name" "\${!name}"; done`;
	const without = { ...env, ...Object.fromEntries(names.map((name) => [name, undefined])) };
	const pairs = (await printed("bash", ["-c", script, "hop", ...names], without)).split("\0").slice(0, -1);
	return new Map(pairs.map((pair) => [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)]));
}

/** The account the nearest `.hop` names; for a git worktree kept elsewhere, the one above its main repository. */
async function hopOf(folder: string): Promise<string> {
	let main: string | undefined;
	for (let at = resolve(folder); ; ) {
		const own = firstLine(await read(join(at, ".hop")));
		if (own !== "") return own;
		// A worktree's .git is a file: "gitdir: <main>/.git/worktrees/<name>".
		const git = main === undefined ? firstLine(await read(join(at, ".git"))) : "";
		if (git.startsWith("gitdir: ")) main = resolve(at, git.slice("gitdir: ".length));
		const above = dirname(at);
		if (above !== at) at = above;
		else if (main !== undefined && main !== "") {
			at = main;
			main = "";
		} else return "";
	}
}

/** The logins of `host` in gh's `hosts.yml`, and the one gh uses (`""`: none). */
export function signedIn(yaml: string, host: string): { readonly logins: readonly string[]; readonly active: string } {
	const logins: string[] = [];
	let active = "";
	let within = false;
	/** How deep `users` stands, and the logins under it (-1: not there): deeper lines are a login's own settings. */
	let users = -1;
	let login = -1;
	for (const line of yaml.split("\n")) {
		const [, space = "", key = "", value = ""] = /^( *)([^\s#][^:]*):\s*(.*)$/.exec(line) ?? [];
		if (key === "") continue;
		const depth = space.length;
		if (depth <= users) users = -1;
		if (depth === 0) within = unquoted(key) === host;
		else if (within && users >= 0) {
			if (login < 0) login = depth;
			if (depth === login) logins.push(unquoted(key));
		} else if (within && key === "users") users = depth;
		else if (within && key === "user") active = unquoted(value);
	}
	return { logins, active };
}

/** YAML quotes what would read as a number. */
const unquoted = (text: string) => text.trim().replace(/^(["'])(.*)\1$/, "$2");
