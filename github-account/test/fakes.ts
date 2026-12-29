// A machine with made-up accounts: a `gh` and a `hop` that answer from files, and git profiles. The programs a
// terminal would run are never the real ones, and nothing leaves the folder.

import { chmod, mkdir, realpath, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

/** `gh auth token` by login, and `gh api user -q .login` by token. `ann-old` isn't signed in any more. */
const GH = `#!/bin/bash
if [ "$1 $2" = "api user" ]; then
	case $GH_TOKEN in made-up-home) echo ann-home ;; made-up-work) echo ann-work ;; "") echo ann-machine ;; *) exit 1 ;; esac
	exit
fi
[ "$1 $2 $3 $5" = "auth token -h -u" ] || exit 2
case $6 in ann-home) echo made-up-home ;; ann-work) echo made-up-work ;; *) echo "no token" >&2; exit 1 ;; esac
`;

/** As the real one: every declared name taken away, then the ones the account has a value for. */
const HOP = `#!/bin/bash
[ "$1" = env ] || exit 2
echo "unset GARDEN_KEY"; echo "unset SHED_KEY"
case $(basename "$(git config -f "$HOP_ACTIVE" include.path)" .gitconfig) in
	home) printf 'export GARDEN_KEY=%q\\n' "home's \\$1 key" ;;
	work) printf 'export GARDEN_KEY=%q\\n' work-key; printf 'export SHED_KEY=%q\\n' shed ;;
esac
`;

export const HOSTS = `github.com:
    git_protocol: ssh
    users:
        ann-home:
            git_protocol: https
        ann-work:
        "1234":
    user: ann-work
git.example.com:
    users:
        ann-elsewhere:
    user: ann-elsewhere
`;

export async function write(path: string, text: string): Promise<string> {
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, text);
	return path;
}

const profile = (login: string, email: string, names: readonly string[]) =>
	`[user]\n\tname = Ann\n\temail = ${email}\n[github]\n\tuser = ${login}\n[env]\n${names.map((name) => `\tvar = ${name}\n`).join("")}`;

/** Writes the machine under `folder`; answers the variables that make a program see it. */
export async function machine(folder: string, options: { readonly profiles?: readonly string[] } = {}) {
	const root = await realpath(folder);
	for (const [name, text] of Object.entries({ gh: GH, hop: HOP }))
		await chmod(await write(join(root, "bin", name), text), 0o755);
	const hop = join(root, "hop");
	await mkdir(hop, { recursive: true });
	const all: Readonly<Record<string, string>> = {
		home: profile("ann-home", "ann@home.example", ["GARDEN_KEY"]),
		work: profile("ann-work", "ann@work.example", ["GARDEN_KEY", "SHED_KEY"]),
		old: profile("ann-old", "ann@old.example", []),
	};
	for (const name of options.profiles ?? ["home", "work"])
		await write(join(hop, `${name}.gitconfig`), all[name] ?? "");
	await write(join(root, ".gitconfig-active"), `[include]\n\tpath = ${join(hop, "home.gitconfig")}\n`);
	await write(join(root, "gh/hosts.yml"), HOSTS);
	// As hop sets it up: git started anywhere in `work/` is the work account's.
	await write(
		join(root, "gitconfig"),
		`[user]\n\tname = Ann\n\temail = ann@machine.example\n[includeIf "gitdir:${join(root, "work")}/"]\n\tpath = ${join(hop, "work.gitconfig")}\n`,
	);
	await write(join(root, "work/.hop"), "work\n");
	await write(join(root, "home/.hop"), "home\n");
	return {
		root,
		env: {
			PATH: `${join(root, "bin")}:${process.env.PATH ?? ""}`,
			HOP_PROFILES: hop,
			GH_CONFIG_DIR: join(root, "gh"),
			GIT_CONFIG_GLOBAL: join(root, "gitconfig"),
			GIT_CONFIG_NOSYSTEM: "1",
		},
	};
}
