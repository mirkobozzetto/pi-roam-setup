#!/usr/bin/env node
// Refuses what gitleaks doesn't know: a personal path, and the names of clients and colleagues. Reads the files as they
// are now, committed or not, and every version of every file, every file's name and every message in the history.
//
// The names are never in the repository: they are read from PRIVATE_NAMES, else ~/.config/pi-roam-setup/private-names.txt,
// one per line, # for a comment. --names refuses to pass without that list; the pre-push hook asks for it, GitHub can't.
// A finding tells the name's line number among the list's names, not the name. What a picture shows is for eyes only.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const LIST = process.env.PRIVATE_NAMES || join(homedir(), ".config/pi-roam-setup/private-names.txt");
/** The made-up people whose folders the tests and the docs name. */
const MADE_UP = new Set(["ann"]);
const HOME_FOLDER = /(?:\/Users\/|\/home\/|\\Users\\+|-Users-)([\w.]+)/g;

const git = (args, input) => execFileSync("git", args, { input, maxBuffer: 2 ** 30 });
const lines = (buffer, end = "\n") => buffer.toString().split(end).filter(Boolean);

const listed = existsSync(LIST);
if (!listed && process.argv.includes("--names")) {
	console.error(`No list of names at ${LIST}: write one, a name per line.`);
	process.exit(1);
}
const names = listed
	? lines(readFileSync(LIST))
			.map((line) => line.replace(/#.*/, "").trim().toLowerCase())
			.filter(Boolean)
	: [];

const found = new Set();

/** Adds what is private in `text`; `where` says where from the number of a line. */
function look(text, where) {
	for (const [at, line] of text.split("\n").entries()) {
		for (const [, name] of line.matchAll(HOME_FOLDER))
			if (!MADE_UP.has(name)) found.add(`personal path: ${where(at + 1)}`);
		const lower = line.toLowerCase();
		for (const [index, name] of names.entries())
			if (lower.includes(name)) found.add(`listed name ${index + 1}: ${where(at + 1)}`);
	}
}

/** A path as a finding may show it: not one that holds a listed name. */
const shown = (path) => (names.some((name) => path.toLowerCase().includes(name)) ? "a file named so" : path);

const now = lines(git(["ls-files", "-z", "--cached", "--others", "--exclude-standard"]), "\0");
for (const path of now) {
	look(path, () => "a file's name");
	if (statSync(path, { throwIfNoEntry: false })?.isFile())
		look(readFileSync(path, "utf8"), (line) => `${shown(path)}:${line}`);
}

const pathOf = new Map();
for (const line of lines(git(["rev-list", "--objects", "--all"]))) pathOf.set(line.slice(0, 40), line.slice(41));
const objects = git(["cat-file", "--batch"], [...pathOf.keys()].join("\n"));
for (let at = 0; at < objects.length; ) {
	const head = objects.indexOf(10, at);
	const [id, type, size] = objects.toString("latin1", at, head).split(" ");
	const text = objects.toString("utf8", head + 1, head + 1 + Number(size));
	at = head + 1 + Number(size) + 1;
	const path = pathOf.get(id);
	const past = `(history, ${id.slice(0, 10)})`;
	if (type === "blob") look(text, (line) => `${shown(path)}:${line} ${past}`);
	if (type === "commit" || type === "tag") look(text, () => `a ${type}'s message or author ${past}`);
	if (path) look(path, () => `a file's name ${past}`);
}

for (const each of found) console.error(each);
console.log(`${now.length} files and ${pathOf.size} objects of the history read, ${found.size} private values.`);
console.log(listed ? `names: ${names.length} checked` : "names: not checked, no list here");
process.exitCode = found.size > 0 ? 1 : 0;
