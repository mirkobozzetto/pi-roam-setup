// The file of what waits (`requests.json`): its shape, and what is due in it at a given time. Nothing here reads a disk
// or a clock, so all of it is tested alone.

import {
	arr,
	bool,
	checkValue,
	EpochMs,
	int,
	obj,
	oneOf,
	opt,
	SessionId,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";

const MINUTE = 60_000;
/** When a date with no time is due. */
const MORNING = "08:00";

export const LineId = str({ pattern: "^[a-z0-9][a-z0-9-]{0,79}$" });
export const Words = str({ min: 1, max: 300 });
export const Day = str({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" });
export const Clock = str({ pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" });
export const Command = str({ min: 1, max: 20_000 });
export const Minutes = int({ min: 1, max: 24 * 60 });

/**
 * A command that says whether all is well: it ends with code 0 and, with `good`, prints something that expression
 * matches. Stopped after `minutes` (1 when left out). Run again every `every` minutes, once when left out.
 */
export const Check = obj({
	run: Command,
	folder: opt(str()),
	good: opt(str({ min: 1 })),
	minutes: opt(Minutes),
	every: opt(int({ min: 1 })),
});
export type Check = Static<typeof Check>;

/** A check's last answer: the last line it printed. */
export const Last = obj({ at: EpochMs, good: bool(), text: str() });

const COMMON = {
	id: LineId,
	what: Words,
	since: opt(Day),
	ticket: opt(str({ min: 1, max: 60 })),
	/** The session told about it; the file's `main` when left out. */
	tell: opt(SessionId),
	/** For the agent that takes it up: never shown on the page. */
	details: opt(str({ max: 20_000 })),
};

/** Something only a person can do. */
export const Todo = obj({ ...COMMON, why: opt(Words) });
export type Todo = Static<typeof Todo>;

/** Something waited for: someone (`who`), a day (`on`, `at`), or an event with no date (`once`). */
export const Wait = obj({
	...COMMON,
	who: opt(Words),
	on: opt(Day),
	at: opt(Clock),
	once: opt(Words),
	check: opt(Check),
	/** What is left to do once its check is good; with none the line leaves by itself then. */
	next: opt(Words),
	last: opt(Last),
	/** Its day came and its session was told. */
	told: opt(bool()),
});
export type Wait = Static<typeof Wait>;

/** A script run again and again, about no line in particular: a reading of messages, a backup. */
export const Watch = obj({
	id: LineId,
	title: Words,
	run: Command,
	folder: opt(str()),
	good: opt(str({ min: 1 })),
	minutes: opt(Minutes),
	every: int({ min: 1 }),
	tell: opt(SessionId),
	last: opt(Last),
});
export type Watch = Static<typeof Watch>;

export const Book = obj({
	main: opt(SessionId),
	/** The language of what its sessions are told. */
	language: opt(oneOf("en", "fr")),
	/** What a ticket's name follows in its address. */
	tickets: opt(str()),
	todo: arr(Todo),
	waiting: arr(Wait),
	watches: opt(arr(Watch)),
});
export type Book = Static<typeof Book>;

export const EMPTY: Book = { todo: [], waiting: [] };

/** Why `value` can't be the file, or `undefined`. */
export function problemOf(value: unknown): string | undefined {
	const shape = checkValue(Book, value);
	if (shape !== undefined) return shape;
	const { todo, waiting, watches = [] } = value as Book;
	const seen = new Set<string>();
	for (const { id } of [...todo, ...waiting, ...watches]) {
		if (seen.has(id)) return `${id}: two lines have this id`;
		seen.add(id);
	}
	for (const line of waiting) {
		if (line.who === undefined && line.on === undefined && line.once === undefined)
			return `${line.id}: it waits for nothing: give who, on or once`;
		if (line.at !== undefined && line.on === undefined) return `${line.id}: a time (at) with no day (on)`;
	}
	for (const { id, on, since } of [...todo, ...waiting] as readonly Wait[])
		for (const day of [on, since]) if (day !== undefined && !isDay(day)) return `${id}: ${day} is no day`;
	for (const { id, good } of [...waiting.map(({ id, check }) => ({ id, good: check?.good })), ...watches])
		if (good !== undefined && !isExpression(good)) return `${id}: good is no regular expression`;
	return undefined;
}

function isDay(day: string): boolean {
	const date = new Date(`${day}T12:00`);
	return !Number.isNaN(date.getTime()) && date.getDate() === Number(day.slice(8));
}

function isExpression(text: string): boolean {
	try {
		return new RegExp(text) !== undefined;
	} catch {
		return false;
	}
}

/** Those waiting for someone, the longest first; then the days, the nearest first; then those with no date. */
export function inOrder(waiting: readonly Wait[]): readonly Wait[] {
	const rank = (line: Wait) => (line.who !== undefined ? 0 : line.on !== undefined ? 1 : 2);
	const key = (line: Wait) => (line.who !== undefined ? (line.since ?? "9") : (dayOf(line) ?? ""));
	return [...waiting].sort((a, b) => rank(a) - rank(b) || (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
}

const dayOf = ({ on, at = MORNING }: Wait) => (on === undefined ? undefined : `${on}T${at}`);

/** Whether a line's day has come, in this machine's time; a line with none has no day to come. */
export function hasCome(line: Wait, now: number): boolean {
	const day = dayOf(line);
	return day !== undefined && new Date(day).getTime() <= now;
}

/** The lines whose session is to be told that their day came. A check tells by itself. */
export const toTell = ({ waiting }: Book, now: number): readonly Wait[] =>
	waiting.filter((line) => line.check === undefined && line.told !== true && hasCome(line, now));

/** What a check needs to run, from a line or a watch. */
export type Due = Check & { readonly id: string; readonly title: string; readonly tell: SessionId | undefined };

/** The checks to run now: never before a line's day, then every `every` minutes, or once. */
export function toCheck({ waiting, watches = [] }: Book, now: number): readonly Due[] {
	const again = (last: Static<typeof Last> | undefined, every: number | undefined) =>
		last === undefined || (every !== undefined && last.at + every * MINUTE <= now);
	return [
		...watches
			.filter(({ last, every }) => again(last, every))
			.map(({ last: _, tell, ...watch }) => ({ ...watch, tell })),
		...waiting.flatMap((line) => {
			const { id, what, tell, check, last, on } = line;
			if (check === undefined || (on !== undefined && !hasCome(line, now)) || !again(last, check.every)) return [];
			return [{ ...check, id, title: what, tell }];
		}),
	];
}

/** Whether a check that ended with `code` and printed `output` says all is well. */
export const isGood = ({ good }: Pick<Check, "good">, code: number | null, output: string) =>
	code === 0 && (good === undefined || new RegExp(good, "m").test(output));

/** A line's id from its words: short, unique among `taken`. */
export function idFor(words: string, taken: ReadonlySet<string>): string {
	const plain = words
		.normalize("NFD")
		.replace(/[^\x20-\x7e]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.slice(0, 48)
		.replace(/^-|-$/g, "");
	const base = plain === "" ? "line" : plain;
	for (let count = 1; ; count += 1) {
		const id = count === 1 ? base : `${base}-${count}`;
		if (!taken.has(id)) return id;
	}
}
