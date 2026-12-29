// What waits, kept in one folder: the file of the lines (`requests.json`), what left it and why (`done.jsonl`), the
// scripts (`runs/`) and the words not yet handed to their session (`letters/`). Every change of the file goes through
// here, one at a time; it may also be edited by hand, and is read again before each use. One that can't be read is
// left as it is: nothing is written over it.

import { createHash } from "node:crypto";
import {
	appendFileSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	realpathSync,
	renameSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { type EpochMs, type Language, type SessionId, uuidv7 } from "@earendil-works/pi-roam/v1";
import {
	type Book,
	type Check,
	type Due,
	EMPTY,
	idFor,
	inOrder,
	isGood,
	problemOf,
	type Todo,
	toCheck,
	toTell,
	type Wait,
} from "./lines.ts";
import { endWords, messages } from "./messages.ts";
import type { Changes, Listed, ScriptRow, Shown } from "./own.ts";
import { type End, type Ended, type Script, Scripts } from "./scripts.ts";

/** How long a ticked or ended line says so before it leaves; unticked meanwhile, it stays. */
export const LEAVES_MS = 4_000;
/** A check that answers sooner is not shown at work. */
const QUICK_MS = 2_000;
/** The most checks at work at once: many may be due together after the machine slept. */
const CHECKS_AT_ONCE = 3;
/** Before words a session didn't take are tried again. */
const RETRY_MS = 5 * 60_000;
const TOLD_LINES = 40;
const TOLD_CHARACTERS = 4_000;
const LINE_MAX = 300;

export const homeFolder = () => process.env.PI_REQUESTS ?? join(homedir(), ".local/state/pi-requests");

type Letter = { readonly session: string | null; readonly text: string };
type Left = { readonly row: ScriptRow; readonly timer: ReturnType<typeof setTimeout> };

export type DeskOptions = {
	readonly home: string;
	/** Hands `text` to a session's agent, once per `id`; rejects where it can't. */
	readonly send: (session: SessionId, text: string, id: string) => Promise<void>;
	/** What is shown changed. */
	readonly changed: () => void;
};

export class Desk {
	readonly #home: string;
	readonly #file: string;
	readonly #send: DeskOptions["send"];
	readonly #changed: () => void;
	readonly #scripts: Scripts;
	/** The lines just ticked, each until it leaves. */
	readonly #ticked = new Map<string, ReturnType<typeof setTimeout>>();
	/** The scripts just ended, shown for a moment more. */
	readonly #left = new Map<string, Left>();
	readonly #retryAt = new Map<string, number>();
	#delivering = false;
	#toDeliver = false;
	#closed = false;

	constructor({ home, send, changed }: DeskOptions) {
		this.#home = home;
		this.#send = send;
		this.#changed = changed;
		this.#file = join(home, "requests.json");
		mkdirSync(join(home, "letters"), { recursive: true, mode: 0o700 });
		this.#scripts = new Scripts(join(home, "runs"), (ended) => this.#ended(ended));
	}

	/** What is due now: days told, checks started, words handed over. */
	round(now = Date.now()): void {
		const { book: read } = this.#read();
		if (read !== undefined) {
			// A check written in the file by hand is none: no plugin that guards the agents' commands has read it.
			const given = this.#given();
			const known = ({ check }: Wait) => check !== undefined && given.has(markOf(check));
			const book = {
				...read,
				waiting: read.waiting.map((line) => (known(line) ? line : { ...line, check: undefined })),
			};
			for (const line of toTell(book, now)) {
				this.#tell(line.tell ?? book.main, this.#words(book)("tellDay", line.what, line.id), line.details);
				this.#set(line.id, { told: true });
			}
			const atWork = this.#scripts.list().flatMap(({ about }) => (about.kind === "check" ? [about.id] : []));
			const due = toCheck(book, now).filter(({ id }) => !atWork.includes(id));
			for (const check of due.slice(0, Math.max(0, CHECKS_AT_ONCE - atWork.length))) this.#check(check);
		}
		this.#changed();
		void this.#deliver();
	}

	/** The session the file names as the main one, told of what has no session of its own. */
	main(): SessionId | undefined {
		return this.#read().book?.main;
	}

	/** Ends the rounds' timers. The scripts go on: the next desk on this folder picks them up. */
	close(): void {
		this.#closed = true;
		for (const timer of this.#ticked.values()) clearTimeout(timer);
		for (const { timer } of this.#left.values()) clearTimeout(timer);
		this.#scripts.close();
	}

	shown(): Shown {
		const { book = EMPTY, trouble = "" } = this.#read();
		const looks = book.waiting.flatMap(({ last }) => last?.at ?? []);
		return {
			todo: book.todo.map(({ id, what, why = "", ticket = "", tell }) => ({
				line: id,
				what,
				why,
				ticket,
				session: tell ?? book.main ?? null,
				done: this.#ticked.has(id),
			})),
			waiting: inOrder(book.waiting).map((line) => ({
				line: line.id,
				what: line.what,
				who: line.who ?? "",
				on: line.on ?? "",
				at: line.at ?? "",
				once: line.once ?? "",
				since: line.since ?? "",
				ticket: line.ticket ?? "",
				session: line.tell ?? book.main ?? null,
				bad: line.last?.good === false,
			})),
			scripts: [
				...[...this.#left.values()].map(({ row }) => row),
				...this.#scripts.list().flatMap((script) => (isQuick(script) ? [] : [rowOf(script, null)])),
			].sort((a, b) => a.startedAt - b.startedAt),
			main: book.main ?? null,
			looked: looks.length === 0 ? null : (Math.max(...looks) as EpochMs),
			tickets: book.tickets ?? "",
			trouble,
		};
	}

	/** A person did it, or takes that back while it still shows. */
	tick(id: string, done: boolean): void {
		const line = this.#book().todo.find((each) => each.id === id);
		if (line === undefined) return;
		clearTimeout(this.#ticked.get(id));
		this.#ticked.delete(id);
		if (done) {
			const leave = () => {
				this.#ticked.delete(id);
				const book = this.#book();
				this.settle(id, "ticked by its person");
				this.#tell(line.tell ?? book.main, this.#words(book)("tellTicked", line.what), line.details);
				this.#changed();
				void this.#deliver();
			};
			this.#ticked.set(id, setTimeout(leave, LEAVES_MS));
		}
		this.#changed();
	}

	/** Stops a script; its session is told once it ended. */
	stop(script: string): boolean {
		return this.#scripts.stop(script);
	}

	/** Puts a line in, of either list, and answers its id. */
	add(list: "todo" | "waiting", line: Omit<Todo, "id"> | Omit<Wait, "id">): string {
		if ("check" in line && line.check !== undefined) this.#give(line.check);
		const book = this.#book();
		const id = idFor(line.what, new Set([...book.todo, ...book.waiting].map((each) => each.id)));
		this.#write({ ...book, [list]: [...book[list], { id, since: today(), ...filled(line) }] });
		return id;
	}

	/** Changes what is given of a line, `""` taking a part away. Another day or check starts anew. */
	change({ line: id, ...parts }: Changes): void {
		if (parts.check !== undefined) this.#give(parts.check);
		const anew = "on" in parts || "at" in parts || "check" in parts;
		this.#set(id, { ...parts, ...(anew ? { told: undefined, last: undefined } : {}) });
	}

	/** Takes a line out; what it was, and why it left, is kept. */
	settle(id: string, why: string): void {
		const book = this.#book();
		const line = [...book.todo, ...book.waiting].find((each) => each.id === id);
		if (line === undefined) throw new Error(`no line ${id} in Requests`);
		appendFileSync(
			join(this.#home, "done.jsonl"),
			`${JSON.stringify({ at: new Date().toISOString(), why, line })}\n`,
			{
				mode: 0o600,
			},
		);
		const others = <T extends { readonly id: string }>(lines: readonly T[]) => lines.filter((each) => each.id !== id);
		this.#write({ ...book, todo: others(book.todo), waiting: others(book.waiting) });
	}

	list(session: SessionId): Listed {
		const { todo, waiting } = this.#book();
		return {
			todo: todo.map(({ id, what, why = "", ticket = "", since = "", details = "" }) => ({
				line: id,
				what,
				why,
				ticket,
				since,
				details,
			})),
			waiting: inOrder(waiting).map(
				({ id, what, who, on, at, once, ticket = "", since = "", details = "", last }) => ({
					line: id,
					what,
					for: [who, on, at, once].filter((each) => each !== undefined).join(", "),
					ticket,
					since,
					details,
					last:
						last === undefined
							? ""
							: `${last.good ? "good" : "not good"}, ${new Date(last.at).toISOString()}: ${last.text}`,
				}),
			),
			scripts: this.#scripts.list().map(({ id, title, seconds, about }) => ({
				script: id,
				title,
				minutes: Math.ceil(seconds / 60),
				yours: about.kind === "session" && about.session === session,
			})),
		};
	}

	/** Starts a session's script. It is told its end. */
	run(
		session: SessionId,
		{ title, command, folder, minutes = 20 }: { title: string; command: string; folder: string; minutes?: number },
	): { readonly script: string; readonly log: string } {
		const about = { kind: "session", session } as const;
		const { id } = this.#scripts.start({ title, command, folder, seconds: minutes * 60, about });
		this.#changed();
		return { script: id, log: join(this.#home, "runs", id, "log") };
	}

	#check({ id, title, run, folder = homedir(), minutes = 1, every = 0 }: Due): void {
		const about = { kind: "check", id, every } as const;
		try {
			this.#scripts.start({ title, command: run, folder, seconds: minutes * 60, about });
			// It shows once it isn't a quick one.
			setTimeout(() => !this.#closed && this.#changed(), QUICK_MS + 50).unref();
		} catch (error) {
			this.#checked(id, title, false, error instanceof Error ? error.message : String(error), "");
		}
	}

	#ended({ script, end, at, printed, log }: Ended): void {
		const { about, title, startedAt } = script;
		const { book } = this.#read();
		const t = this.#words(book ?? EMPTY);
		const seconds = Math.round((at - startedAt) / 1000);
		const after = seconds < 60 ? t("seconds", seconds) : t("minutesSeconds", Math.floor(seconds / 60), seconds % 60);
		const how = endWords(end, t);
		const end_ = printed.trimEnd();
		const tail = end_.split("\n").slice(-TOLD_LINES).join("\n").slice(-TOLD_CHARACTERS);
		const what = [...(tail === "" ? [] : [t("printed", tail)]), ...(tail === end_ ? [] : [t("whole", log)])].join(
			"\n\n",
		);
		if (about.kind === "session") this.#tell(about.session, t("tellScript", title, how, after), what);
		else if (book !== undefined) {
			const line = book.waiting.find((each) => each.id === about.id);
			// It may have left meanwhile.
			if (line !== undefined) {
				const good = end.kind === "ended" && isGood({ good: line.check?.good }, end.code, printed);
				this.#checked(about.id, title, good, good ? (end_.split("\n").at(-1) ?? "") : how, what);
			}
		}
		if (!isQuick(script, at)) {
			const timer = setTimeout(() => {
				this.#left.delete(script.id);
				this.#changed();
			}, LEAVES_MS);
			this.#left.set(script.id, { row: rowOf(script, end), timer });
		}
		this.#changed();
		void this.#deliver();
	}

	/** A check answered: `text` in one line, `more` for the session. Told when it turns bad, not each time it stays so. */
	#checked(id: string, title: string, good: boolean, text: string, more: string): void {
		const book = this.#book();
		const line = book.waiting.find((each) => each.id === id);
		if (line === undefined) return;
		const { last, tell } = line;
		this.#set(id, { last: { at: Date.now() as EpochMs, good, text: text.slice(0, LINE_MAX) } });
		const t = this.#words(book);
		const session = tell ?? book.main;
		if (!good) {
			if (last?.good !== false)
				this.#tell(session, t("tellBad", title, text), [more, line.details].filter(Boolean).join("\n\n"));
		} else if (line.check?.every === undefined) {
			if (line.next === undefined) this.settle(id, `its check was good: ${text}`);
			else this.#tell(session, t("tellNext", title, line.next, id), line.details);
		}
	}

	/** The marks of the checks agents gave through their tools: the only commands of the file that run. */
	#given(): Set<string> {
		try {
			return new Set(JSON.parse(readFileSync(join(this.#home, "given.json"), "utf8")));
		} catch {
			return new Set();
		}
	}

	#give(check: Check): void {
		writeWhole(join(this.#home, "given.json"), JSON.stringify([...this.#given().add(markOf(check))]));
	}

	#words({ language }: Book) {
		return messages.in(language as Language | undefined);
	}

	/** Leaves words for a session, handed over at once or as soon as it can be, also after a restart. */
	#tell(session: string | undefined, text: string, more = ""): void {
		const letter: Letter = { session: session ?? null, text: more === "" ? text : `${text}\n\n${more}` };
		writeWhole(join(this.#home, "letters", `${uuidv7()}.json`), JSON.stringify(letter));
	}

	/** One at a time, however often it is asked: what comes meanwhile goes after. */
	async #deliver(): Promise<void> {
		this.#toDeliver = true;
		if (this.#delivering) return;
		this.#delivering = true;
		try {
			while (this.#toDeliver && !this.#closed) {
				this.#toDeliver = false;
				for (const name of readdirSync(join(this.#home, "letters")).sort()) await this.#hand(name);
			}
		} finally {
			this.#delivering = false;
		}
	}

	/** Hands over one letter; its session may be archived, then the main one gets it. */
	async #hand(name: string): Promise<void> {
		if (this.#closed || !name.endsWith(".json") || Date.now() < (this.#retryAt.get(name) ?? 0)) return;
		const file = join(this.#home, "letters", name);
		const { session, text } = JSON.parse(readFileSync(file, "utf8")) as Letter;
		const main = this.#read().book?.main;
		const to = [...new Set([session, main])].filter((each): each is SessionId => typeof each === "string");
		if (await this.#handed(to, text, name)) {
			unlinkSync(file);
			this.#retryAt.delete(name);
		} else this.#retryAt.set(name, Date.now() + RETRY_MS);
	}

	async #handed(sessions: readonly SessionId[], text: string, id: string): Promise<boolean> {
		for (const session of sessions)
			try {
				await this.#send(session, text, id);
				return true;
			} catch (error) {
				console.warn(`requests: ${session} not told: ${error instanceof Error ? error.message : error}`);
			}
		return false;
	}

	#read(): { readonly book?: Book; readonly trouble?: string } {
		let text: string;
		try {
			text = readFileSync(this.#file, "utf8");
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === "ENOENT") return { book: EMPTY };
			return { trouble: String(error) };
		}
		try {
			const value: unknown = JSON.parse(text);
			const trouble = problemOf(value);
			return trouble === undefined ? { book: value as Book } : { trouble };
		} catch (error) {
			return { trouble: String(error) };
		}
	}

	#book(): Book {
		const { book, trouble } = this.#read();
		if (book === undefined) throw new Error(`${this.#file} can't be read, mend it first: ${trouble}`);
		return book;
	}

	/** Gives line `id` these parts, `undefined` and `""` taking one away. */
	#set(id: string, parts: Readonly<Record<string, unknown>>): void {
		const book = this.#book();
		let found = false;
		const changed = <T extends { readonly id: string }>(lines: readonly T[]) =>
			lines.map((each) => {
				if (each.id !== id) return each;
				found = true;
				return filled({ ...each, ...parts });
			});
		const next = {
			...book,
			todo: changed(book.todo),
			waiting: changed(book.waiting),
		};
		if (!found) throw new Error(`no line ${id} in Requests`);
		this.#write(next as Book);
	}

	#write(book: Book): void {
		const trouble = problemOf(book);
		if (trouble !== undefined) throw new Error(trouble);
		writeWhole(this.#file, `${JSON.stringify(book, undefined, "\t")}\n`);
		this.#changed();
	}
}

const markOf = ({ run, folder = "" }: Check) => createHash("sha256").update(`${folder}\0${run}`).digest("hex");

const isQuick = ({ about, startedAt }: Script, now = Date.now()) =>
	about.kind === "check" && now - startedAt < QUICK_MS;

function rowOf({ id, title, about, startedAt, seconds }: Script, end: End | null): ScriptRow {
	return {
		script: id,
		title,
		session: about.kind === "session" ? (about.session as SessionId) : null,
		every: about.kind === "check" ? about.every : 0,
		startedAt: startedAt as EpochMs,
		minutes: Math.ceil(seconds / 60),
		end: end && { kind: end.kind, code: end.kind === "ended" ? end.code : -1 },
	};
}

/** Without the parts that have nothing in them. */
function filled<T extends object>(line: T): T {
	return Object.fromEntries(Object.entries(line).filter(([, part]) => part !== undefined && part !== "")) as T;
}

function today(): string {
	const now = new Date();
	const two = (count: number) => String(count).padStart(2, "0");
	return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** Never half written, and through a link to where it leads. */
function writeWhole(file: string, text: string): void {
	let to = file;
	try {
		to = realpathSync(file);
	} catch {
		// Not there yet.
	}
	writeFileSync(`${to}.new`, text, { mode: 0o600 });
	renameSync(`${to}.new`, to);
}
