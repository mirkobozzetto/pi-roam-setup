// What a typed text asks for, and which folders it finds: no file is read here, so it can be tested alone.

/** What is typed as a path, in full and without its last slash; `undefined` where it is words. */
export function typedPath(text: string, home: string): string | undefined {
	let path = text.trim();
	if (path === "~") path = home;
	else if (path.startsWith("~/")) path = home + path.slice(1);
	if (!path.startsWith("/")) return undefined;
	// `.` and `..` stay: taken out by their spelling, they would lead elsewhere after a link.
	return path.replace(/\/{2,}/g, "/").replace(/(.)\/$/, "$1");
}

/** `path` as it is read: from `~` in the home folder. */
export function shownPath(path: string, home: string): string {
	if (path === home) return "~";
	return path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path;
}

export const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);

export const pathIn = (folder: string, name: string) => `${folder === "/" ? "" : folder}/${name}`;

/** A path being typed: the folder to list, and how the names wanted in it start. */
export type Completion = { readonly folder: string; readonly start: string };

export function completionOf(text: string, home: string): Completion | undefined {
	const path = typedPath(text, home);
	if (path === undefined) return undefined;
	const typed = text.trim();
	if (typed.endsWith("/") || typed === "~" || path.endsWith("/..")) return { folder: path, start: "" };
	return { folder: path.slice(0, path.lastIndexOf("/")) || "/", start: nameOf(path) };
}

/** The `names` of a folder that complete `start`, one spelled just so first. Hidden ones only after a dot. */
export function completing(names: readonly string[], start: string): readonly string[] {
	const wanted = plain(start);
	const found = names.filter((name) => plain(name).startsWith(wanted) && (!name.startsWith(".") || start[0] === "."));
	return found.sort((a, b) => Number(plain(b) === wanted) - Number(plain(a) === wanted) || byName(a, b));
}

/**
 * The best `limit` of `paths` for the words of `text`, in any order: those with every word as typed before those with
 * letters missing, then those whose own name is the text, or starts with it. Hidden folders only where a dot is typed.
 */
export function search(paths: Iterable<string>, text: string, home: string, limit: number): readonly string[] {
	const wanted = plain(text.trim());
	const words = wanted.split(/\s+/);
	const best: Match[] = [];
	for (const path of new Set(paths)) {
		if (!wanted.includes(".") && path.includes("/.")) continue;
		const match = matchOf(path, plain(shownPath(path, home)), wanted, words);
		const last = best[limit - 1];
		if (match === undefined || (last !== undefined && byMatch(match, last) >= 0)) continue;
		// Put in its place among the few kept: a large index is never sorted whole.
		let at = Math.min(best.length, limit);
		while (at > 0 && byMatch(match, best[at - 1]!) < 0) at--;
		best.splice(at, 0, match);
		best.length = Math.min(best.length, limit);
	}
	return best.map(({ path }) => path);
}

type Match = { readonly path: string; readonly loose: number; readonly name: number };

function matchOf(path: string, text: string, wanted: string, words: readonly string[]): Match | undefined {
	const parts = text.split("/");
	let loose = 0;
	for (const word of words) {
		if (text.includes(word)) continue;
		// Letters may miss within one folder's name, never across its parents'; two letters alone would find anything.
		if (word.length < 3 || !parts.some((part) => hasLetters(part, word))) return undefined;
		loose++;
	}
	const own = parts.at(-1)!;
	return { path, loose, name: own === wanted ? 2 : Number(own.startsWith(wanted)) };
}

const byMatch = (a: Match, b: Match) => a.loose - b.loose || b.name - a.name || byName(a.path, b.path);

/** Whether `text` has the letters of `word` in their order, others between them or not. */
function hasLetters(text: string, word: string): boolean {
	let at = 0;
	for (const letter of text) if (letter === word[at]) at++;
	return at === word.length;
}

/** Without accents or capitals, however the disk spells them. */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const { compare: byName } = new Intl.Collator("en", { numeric: true });
