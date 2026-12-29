// What the plugin's server gives the page and the agents: the lines and the scripts as they are shown, and what may be
// done to them. An agent's details and commands never go to the page.

import {
	arr,
	bool,
	described,
	EpochMs,
	int,
	lit,
	method,
	nul,
	obj,
	oneOf,
	opt,
	Server,
	SessionId,
	type Static,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { Check, Clock, Command, Day, LineId, Minutes, Words } from "./lines.ts";
import { requestsPlugin } from "./plugin.ts";

/** Something to do, as the page shows it: `session`, told once done, and whether it was just ticked and leaves in a moment. */
export const TodoRow = obj({
	line: LineId,
	what: str(),
	why: str(),
	ticket: str(),
	session: union([nul(), SessionId]),
	done: bool(),
});
export type TodoRow = Static<typeof TodoRow>;

/** Something waited for: `who`, `on` or `once` has words. `session` is told; `bad`: its last check wasn't good. */
export const WaitRow = obj({
	line: LineId,
	what: str(),
	who: str(),
	on: str(),
	at: str(),
	once: str(),
	since: str(),
	ticket: str(),
	session: union([nul(), SessionId]),
	bad: bool(),
});
export type WaitRow = Static<typeof WaitRow>;

/** How a script ended (`scripts.ts`), its code -1 where it has none. */
export const EndRow = obj({ kind: oneOf("ended", "stopped", "late", "much", "lost"), code: int() });

/** A script at work, or ended a moment ago. `session`: whose it is (`null`: a check's). `every`: minutes, 0 for once. */
export const ScriptRow = obj({
	script: str(),
	title: str(),
	session: union([nul(), SessionId]),
	every: int({ min: 0 }),
	startedAt: EpochMs,
	minutes: int({ min: 1 }),
	end: union([nul(), EndRow]),
});
export type ScriptRow = Static<typeof ScriptRow>;

/** All the page shows but the questions, which are Pi's own requests. Each page keeps its project's. */
export const Shown = obj({
	todo: arr(TodoRow),
	waiting: arr(WaitRow),
	scripts: arr(ScriptRow),
	/** The session the file names as its main one. */
	main: union([nul(), SessionId]),
	/** When a check last answered. */
	looked: union([nul(), EpochMs]),
	/** What a ticket's name follows in its address (`""`: nowhere). */
	tickets: str(),
	/** Why the file can't be read (`""`: it can). */
	trouble: str(),
});
export type Shown = Static<typeof Shown>;

/** The page's hold. Owners only: it shows what agents of every project wrote. */
export const RequestsDesk = requestsPlugin.remote("desk", {
	version: 2,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { shown: Shown },
	methods: {
		tick: method(obj({ line: LineId, done: bool() })),
		stop: method(obj({ script: str() })),
	},
});

const TICKET = described(str({ max: 60 }), "Its ticket's name, as GRA-12.");
const DETAILS = described(
	str({ max: 20_000 }),
	"What the agent that takes it up needs to know. Never shown to people.",
);
const SINCE = described(Day, "Since when, as 2027-01-31. Today when left out.");

const WAIT = {
	what: described(Words, "One short sentence people read beside who or the day: what they owe, or what you do then."),
	who: opt(described(str({ max: 300 }), "Who is waited for: a first name.")),
	on: opt(described(union([Day, lit("")]), "The day waited for, as 2027-01-31: you are told that day.")),
	at: opt(described(union([Clock, lit("")]), "Its time, as 09:30. 08:00 when left out.")),
	once: opt(described(str({ max: 300 }), "An event with no date, in a few words: shown folded, never told.")),
	since: opt(SINCE),
	ticket: opt(TICKET),
	details: opt(DETAILS),
	check: opt(
		described(
			Check,
			"A command that says whether all is well: code 0, and output that `good` (a regular expression) matches. " +
				"Stopped after `minutes` (1). Run on the line's day, or now with none; again every `every` minutes, else " +
				"once. Good: nobody is told, and a line checked once leaves. Not good: you are told.",
		),
	),
	next: opt(described(str({ max: 300 }), "What is left to do once its check is good: you are told instead.")),
};

export const NewTodo = obj({
	what: described(Words, "What to do, one short sentence that starts with a verb."),
	why: described(Words, "Where to do it, then what it lets you do."),
	ticket: opt(TICKET),
	details: opt(DETAILS),
});

export const NewWait = obj(WAIT);

export const Changes = obj({
	line: described(LineId, "The line's id, from `list`."),
	...WAIT,
	what: opt(WAIT.what),
	why: opt(described(str({ max: 300 }), "For something to do: where, then what for.")),
});
export type Changes = Static<typeof Changes>;

const RUN = {
	title: described(Words, "What people read while it runs, as: The app's tests."),
	command: described(Command, "The shell command, as you would give it to `bash`."),
	minutes: opt(described(Minutes, "Stopped after so many minutes, 20 when left out.")),
};

export const Run = obj({
	...RUN,
	folder: opt(described(str(), "Where it runs: this conversation's folder when left out.")),
});

const LineAnswer = obj({ line: LineId });

/** What `list` answers: the lines as the file has them, and the scripts at work. */
export const Listed = obj({
	todo: arr(obj({ line: LineId, what: str(), why: str(), ticket: str(), since: str(), details: str() })),
	waiting: arr(
		obj({
			line: LineId,
			what: str(),
			for: str(),
			ticket: str(),
			since: str(),
			details: str(),
			last: str(),
		}),
	),
	scripts: arr(obj({ script: str(), title: str(), minutes: int(), yours: bool() })),
});
export type Listed = Static<typeof Listed>;

/** The agents' hold, for the session its worker runs. */
export const AgentsDesk = requestsPlugin.remote("agents-desk", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ session: SessionId }),
	methods: {
		todo: method(NewTodo, LineAnswer),
		wait: method(NewWait, LineAnswer),
		change: method(Changes),
		settle: method(obj({ line: LineId, why: Words })),
		list: method(obj({}), Listed),
		run: method(obj({ ...RUN, folder: str() }), obj({ script: str(), log: str() })),
		stop: method(obj({ script: str() }), obj({ stopped: bool() })),
	},
});
