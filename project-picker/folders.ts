// The folders of this machine: an index of those near the home folder, kept a minute, and one folder read at a time.
// Every reading has an end, in time and in number: a disk may be slow, or wait for a person's leave to be read.

import type { Dirent } from "node:fs";
import { opendir, readdir, realpath, stat } from "node:fs/promises";
import { join } from "node:path";
import type { Found, Problem } from "./own.ts";
import { completing, completionOf, pathIn, search } from "./paths.ts";

/** How many levels below the home folder are read. */
const LEVELS = 4;
const MOST_FOLDERS = 20_000;
const WALK_MS = 4_000;
const KEPT_MS = 60_000;
/** How long the first question waits for the disk before it is told what was found so far. */
const FIRST_MS = 400;
const SHOWN = 60;
const USUAL = 16;

/** What is made by tools or by the system, never a place to work in. */
const LEFT_OUT = new Set(
	"node_modules vendor venv __pycache__ target dist build Pods DerivedData Library Applications".split(" "),
);
/** A Mac shows these folders as one file. */
const PACKAGE = /\.(?:app|bundle|framework|photoslibrary|musiclibrary|tvlibrary|xcodeproj|xcassets)$/i;
/** Found, but not looked into: a Mac asks the person before these are read. */
const MEDIA = new Set(["Movies", "Music", "Pictures"]);
/** Looked into last. */
const ARCHIVES = new Set(["archive", "archives", "_archive", "vault", "media", "_media"]);

export class FolderIndex {
	readonly #home: string;
	#found: readonly string[];
	#at = 0;
	#from = "";
	#walk: Promise<void> | undefined;

	constructor(home: string) {
		this.#home = home;
		this.#found = [home];
	}

	async find(text: string, also: readonly string[]): Promise<Found> {
		const typed = completionOf(text, this.#home);
		if (typed !== undefined) return complete(typed.folder, typed.start);
		const first = this.#at === 0;
		this.#refresh(also);
		if (first) await Promise.race([this.#walk, later(FIRST_MS)]);
		const folders =
			text.trim() === ""
				? this.#found.filter((path) => path !== this.#home || also.length === 0).slice(0, USUAL)
				: search([...also, ...this.#found], text, this.#home, SHOWN);
		return { folders: [...folders], looking: this.#walk !== undefined, problem: null };
	}

	/** Reads the disk again where the index is old; what it had shows meanwhile. */
	#refresh(also: readonly string[]): void {
		const from = JSON.stringify([...also].sort());
		if (this.#walk !== undefined || (from === this.#from && Date.now() - this.#at < KEPT_MS)) return;
		const found = [this.#home];
		if (this.#at === 0) this.#found = found;
		this.#at = Date.now();
		this.#from = from;
		this.#walk = walk(this.#home, also, found).finally(() => {
			this.#found = found;
			this.#walk = undefined;
		});
	}
}

/** Puts into `found` the folders below `home` and `also`, level by level, each once however many links lead to it. */
async function walk(home: string, also: readonly string[], found: string[]): Promise<void> {
	const ends = Date.now() + WALK_MS;
	// By level, then the same for the archives, then for links: a folder is looked into at its own place first.
	const queues: string[][] = Array.from({ length: LEVELS * 3 }, () => []);
	queues[0]!.push(home);
	queues[1]!.push(...also);
	const known = new Set(found);
	const seen = new Set<string>();
	for (;;) {
		const at = queues.findIndex((queue) => queue.length > 0);
		if (at === -1) return;
		const folder = queues[at]!.shift()!;
		const read = await Promise.race([readOnce(folder, seen), later(ends - Date.now())]);
		if (read === undefined) return;
		const last = at % LEVELS === LEVELS - 1;
		for (const { name, link } of read) {
			if (name.startsWith(".") || LEFT_OUT.has(name) || PACKAGE.test(name)) continue;
			const path = pathIn(folder, name);
			if (known.has(path)) continue;
			if (known.size >= MOST_FOLDERS) return;
			known.add(path);
			found.push(path);
			if (last || MEDIA.has(name)) continue;
			const band = Math.max(Math.floor(at / LEVELS), link ? 2 : ARCHIVES.has(name.toLowerCase()) ? 1 : 0);
			queues[band * LEVELS + (at % LEVELS) + 1]!.push(path);
		}
	}
}

/** The folders in `folder`; none where it can't be read, or was under another path. */
async function readOnce(folder: string, seen: Set<string>): Promise<readonly Inside[]> {
	try {
		const { dev, ino } = await stat(folder);
		const id = `${dev}:${ino}`;
		if (seen.has(id)) return [];
		seen.add(id);
		return await foldersIn(folder);
	} catch {
		return [];
	}
}

type Inside = { readonly name: string; readonly link: boolean };

/** The folders in `folder`, links to one too. */
async function foldersIn(folder: string): Promise<readonly Inside[]> {
	const isFolder = async (entry: Dirent) =>
		entry.isDirectory() ||
		(entry.isSymbolicLink() &&
			(await stat(join(folder, entry.name)).then(
				(info) => info.isDirectory(),
				() => false,
			)));
	const inside: Inside[] = [];
	for (const entry of await readdir(folder, { withFileTypes: true }))
		if (await isFolder(entry)) inside.push({ name: entry.name, link: entry.isSymbolicLink() });
	return inside.sort((a, b) => compare(a.name, b.name));
}

async function complete(folder: string, start: string): Promise<Found> {
	const read = await Promise.race([
		foldersIn(folder).catch((error: unknown) => problemOf(error)),
		later(WALK_MS).then((): Problem => "closed"),
	]);
	if (typeof read === "string") return { folders: [], looking: false, problem: read };
	const names = read.map(({ name }) => name);
	const inside = completing(names, start).map((name) => pathIn(folder, name));
	return { folders: [...(start === "" ? [folder] : []), ...inside].slice(0, SHOWN), looking: false, problem: null };
}

/** The real path of a folder Pi can read, links followed, or why it has none. */
export async function placeFolder(path: string): Promise<{ readonly folder: string } | { readonly problem: Problem }> {
	try {
		const folder = await realpath(path);
		if (!(await stat(folder)).isDirectory()) return { problem: "file" };
		await (await opendir(folder)).close();
		return { folder };
	} catch (error) {
		return { problem: problemOf(error) };
	}
}

/** Whether both paths lead to one folder, whatever links or capitals they are written with. */
export async function isSameFolder(one: string, other: string): Promise<boolean> {
	if (one === other) return true;
	try {
		const [a, b] = await Promise.all([stat(one), stat(other)]);
		return a.dev === b.dev && a.ino === b.ino;
	} catch {
		return false;
	}
}

function problemOf(error: unknown): Problem {
	const { code } = error as NodeJS.ErrnoException;
	if (code === "ENOENT") return "gone";
	return code === "ENOTDIR" ? "file" : "closed";
}

const later = (ms: number) =>
	new Promise<undefined>((resolve) => {
		setTimeout(() => resolve(undefined), Math.max(0, ms)).unref();
	});

const { compare } = new Intl.Collator("en", { numeric: true });
