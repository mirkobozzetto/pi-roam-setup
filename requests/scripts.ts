// The scripts at work: started, followed, stopped. Each is a shell command in a process group of its own, whose folder
// (`runs/<id>`) holds all there is to know of it: what it is, its group's number, its output, its exit code. It needs no
// Pi to end: its own shell stops it at its limit. So a restart of Pi, or a new version of this plugin, picks up the
// ones still running and loses none.

import { execFileSync, spawn } from "node:child_process";
import {
	closeSync,
	existsSync,
	fstatSync,
	mkdirSync,
	openSync,
	readdirSync,
	readFileSync,
	readSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { uuidv7 } from "@earendil-works/pi-roam/v1";

/**
 * Runs `$0/command` for `$1` seconds at most, then ends all it started, itself last: what it leaves running would have
 * no limit. `why` is there when something else than its own end ended it.
 */
const SHELL = `
echo $$ > "$0/group"
/bin/bash "$0/command" > "$0/log" 2>&1 < /dev/null &
work=$!
( sleep "$1"; echo late > "$0/why"; trap "" TERM; kill -TERM -$$; sleep 3; kill -KILL -$$ ) > /dev/null 2>&1 &
wait $work
code=$?
[ -e "$0/why" ] || { echo $code > "$0/exit.new" && mv "$0/exit.new" "$0/exit"; }
kill -KILL -$$
`;

const LOOK_MS = 1_000;
/** From being asked to end to being ended. */
const GRACE_MS = 3_000;
/** A script that prints more is stopped: it would fill the disk. */
const PRINTED_MAX = 200_000_000;
/** The most of what one printed that is read back. */
const READ_MAX = 100_000;
/** How long the folder of one that ended is kept. */
const KEPT_MS = 7 * 24 * 3_600_000;

/** What a script is, as whoever starts it says. */
export type Start = {
	readonly title: string;
	readonly command: string;
	readonly folder: string;
	readonly seconds: number;
	/** What its end is about, for whoever started it. */
	readonly about: About;
};

export type About =
	| { readonly kind: "session"; readonly session: string }
	/** A check of the file's line or watch `id`, run again every `every` minutes (0: once). */
	| { readonly kind: "check"; readonly id: string; readonly every: number };

export type Script = Omit<Start, "command"> & { readonly id: string; readonly startedAt: number };

/** How one ended: by itself with a code, or stopped by someone, by its limit, by its output, or with the machine. */
export type End =
	| { readonly kind: "ended"; readonly code: number }
	| { readonly kind: "stopped" | "late" | "much" | "lost" };

export type Ended = {
	readonly script: Script;
	readonly end: End;
	readonly at: number;
	/** What it printed, only the end of it where that is long; and the file that has it all. */
	readonly printed: string;
	readonly log: string;
};

type Running = { readonly script: Script; group: number | undefined };

export class Scripts {
	readonly #folder: string;
	readonly #running = new Map<string, Running>();
	readonly #ended: (ended: Ended) => void;
	#timer: ReturnType<typeof setInterval> | undefined;

	/** Picks up those that `folder` knows. `ended` is told of every end, also of one that came while nothing looked. */
	constructor(folder: string, ended: (ended: Ended) => void) {
		this.#folder = folder;
		this.#ended = ended;
		mkdirSync(folder, { recursive: true, mode: 0o700 });
		for (const id of readdirSync(folder)) this.#pickUp(id);
		this.#look();
	}

	/** Those at work, the oldest first. */
	list(): readonly Script[] {
		return [...this.#running.values()].map(({ script }) => script);
	}

	/** Refused, with the reason, where it can't start. */
	start({ command, ...start }: Start): Script {
		if (!statSync(start.folder, { throwIfNoEntry: false })?.isDirectory())
			throw new Error(`no folder ${start.folder} on the machine Pi runs on`);
		const script: Script = { ...start, id: uuidv7(), startedAt: Date.now() };
		const at = this.#at(script.id);
		mkdirSync(at, { mode: 0o700 });
		writeFileSync(join(at, "command"), command);
		writeFileSync(join(at, "script.json"), JSON.stringify(script));
		const shell = spawn("/bin/bash", ["-c", SHELL, at, String(start.seconds)], {
			cwd: start.folder,
			detached: true,
			stdio: "ignore",
		});
		shell.on("error", () => {}); // It has no group then, and the next look finds it lost.
		shell.unref();
		this.#running.set(script.id, { script, group: shell.pid });
		this.#follow();
		return script;
	}

	/** Whether there was one to stop. Its end is told once all of it is gone. */
	stop(id: string, why: "stopped" | "much" = "stopped"): boolean {
		const running = this.#running.get(id);
		if (running === undefined) return false;
		writeFileSync(join(this.#at(id), "why"), why);
		signal(running.group, "SIGTERM");
		setTimeout(() => this.#running.has(id) && signal(running.group, "SIGKILL"), GRACE_MS).unref();
		return true;
	}

	/** Leaves the scripts at work: another `Scripts` picks them up. */
	close(): void {
		clearInterval(this.#timer);
		this.#running.clear();
	}

	#at(id: string): string {
		return join(this.#folder, id);
	}

	#pickUp(id: string): void {
		const at = this.#at(id);
		if (existsSync(join(at, "told"))) {
			if (Date.now() - statSync(join(at, "told")).mtimeMs > KEPT_MS) rmSync(at, { recursive: true });
			return;
		}
		let script: Script;
		try {
			script = JSON.parse(readFileSync(join(at, "script.json"), "utf8"));
		} catch {
			return; // Not one of ours, or never started.
		}
		const group = Number(wordIn(join(at, "group"))) || undefined;
		// After a restart of the machine its number may be another program's.
		this.#running.set(id, { script, group: group !== undefined && isShellOf(group, at) ? group : undefined });
	}

	#follow(): void {
		this.#timer ??= setInterval(() => this.#look(), LOOK_MS);
	}

	#look(): void {
		for (const [id, { script, group }] of [...this.#running]) {
			const at = this.#at(id);
			if (group !== undefined && signal(group, 0)) {
				if (
					existsSync(join(at, "log")) &&
					statSync(join(at, "log")).size > PRINTED_MAX &&
					!existsSync(join(at, "why"))
				)
					this.stop(id, "much");
				continue;
			}
			this.#running.delete(id);
			writeFileSync(join(at, "told"), "");
			const log = join(at, "log");
			this.#ended({ script, end: endIn(at), at: Date.now(), printed: endOf(log), log });
		}
		if (this.#running.size > 0) this.#follow();
		else {
			clearInterval(this.#timer);
			this.#timer = undefined;
		}
	}
}

function endIn(at: string): End {
	const why = wordIn(join(at, "why"));
	if (why === "stopped" || why === "late" || why === "much") return { kind: why };
	const code = wordIn(join(at, "exit"));
	return code === "" ? { kind: "lost" } : { kind: "ended", code: Number(code) };
}

/** A log's last characters, without its colours. */
function endOf(log: string): string {
	let file: number;
	try {
		file = openSync(log, "r");
	} catch {
		return "";
	}
	try {
		const { size } = fstatSync(file);
		const bytes = Buffer.alloc(Math.min(size, READ_MAX));
		readSync(file, bytes, 0, bytes.length, size - bytes.length);
		// biome-ignore lint/suspicious/noControlCharactersInRegex: colours are what is taken out.
		return bytes.toString("utf8").replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "");
	} finally {
		closeSync(file);
	}
}

function wordIn(file: string): string {
	try {
		return readFileSync(file, "utf8").trim();
	} catch {
		return "";
	}
}

/** Whether anything of the group took it: 0 only asks. */
function signal(group: number | undefined, name: NodeJS.Signals | 0): boolean {
	try {
		return group !== undefined && process.kill(-group, name);
	} catch {
		return false;
	}
}

function isShellOf(group: number, at: string): boolean {
	try {
		return execFileSync("/bin/ps", ["-o", "command=", "-p", String(group)], { encoding: "utf8" }).includes(at);
	} catch {
		return false;
	}
}
