// The desk on a folder of its own, with real scripts and no Pi: what is told to whom, what leaves, what is kept.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, beforeEach, it } from "node:test";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { Desk } from "../desk.ts";
import type { Book, Wait } from "../lines.ts";
import type { Changes } from "../own.ts";

const root = mkdtempSync(join(tmpdir(), "desk-"));
after(() => rmSync(root, { recursive: true, force: true }));

const MAIN = "main" as SessionId;
const APP = "app" as SessionId;
let home = "";
let desk: Desk;
type Told = { readonly session: string; readonly text: string };
let told: Told[] = [];
/** The sessions that take nothing: archived ones. */
let deaf: readonly string[] = [];

const open = (commands = true) => {
	desk = new Desk({
		home,
		commands,
		changed: () => {},
		send: async (session, text) => {
			if (deaf.includes(session)) throw new Error("archived");
			told.push({ session, text });
		},
	});
};
beforeEach(() => {
	home = mkdtempSync(join(root, "home-"));
	told = [];
	deaf = [];
	open();
});
afterEach(() => desk.close());

const file = () => join(home, "requests.json");
const write = (book: Partial<Book>) =>
	writeFileSync(file(), JSON.stringify({ main: MAIN, todo: [], waiting: [], ...book }));
const read = () => JSON.parse(readFileSync(file(), "utf8")) as Book;
const done = () => (existsSync(join(home, "done.jsonl")) ? readFileSync(join(home, "done.jsonl"), "utf8") : "");
const within = async (what: () => boolean, ms = 10_000) => {
	const until = Date.now() + ms;
	while (!what()) {
		assert.ok(Date.now() < until, `in time: ${JSON.stringify(told)}`);
		await new Promise((settled) => setTimeout(settled, 50));
	}
};
const wait = (line: Partial<Wait>) => ({ what: "x", ...line }) as Omit<Wait, "id">;

it("starts with nothing, then keeps what agents put in, in a file people can read", () => {
	assert.deepEqual(desk.shown().waiting, []);
	const id = desk.add("waiting", wait({ what: "Owes the colour", who: "Bea", ticket: "", details: "Ask her twice" }));
	assert.equal(id, "owes-the-colour");
	assert.match(read().waiting[0]?.since ?? "", /^\d{4}-\d{2}-\d{2}$/);
	assert.equal("ticket" in read().waiting[0]!, false);
	const [row] = desk.shown().waiting;
	assert.equal(row?.who, "Bea");
	assert.doesNotMatch(JSON.stringify(desk.shown()), /twice/);
	assert.match(JSON.stringify(desk.list(APP)), /twice/);
	assert.throws(() => desk.add("waiting", wait({ what: "Nothing" })), /waits for nothing/);
	assert.equal(read().waiting.length, 1);
});

it("tells a day once, to the line's own session, and again once it moved", async () => {
	write({ waiting: [{ id: "a", what: "Try it with Bea", on: "2027-01-04", tell: APP, details: "At her office" }] });
	desk.round(new Date("2027-01-03T12:00").getTime());
	assert.equal(told.length, 0);
	const day = new Date("2027-01-04T08:00").getTime();
	desk.round(day);
	desk.round(day);
	await within(() => told.length === 1);
	assert.equal(told[0]?.session, APP);
	assert.match(told[0]?.text ?? "", /Try it with Bea.*At her office/s);
	desk.change({ line: "a", on: "2027-01-05" } as Changes);
	desk.round(new Date("2027-01-05T08:00").getTime());
	await within(() => told.length === 2);
	assert.equal(read().waiting.length, 1);
});

it("ticked, a line shows it, leaves, and its session is told; unticked in time, it stays", async () => {
	write({ todo: [{ id: "a", what: "Plug the phone in", tell: APP }] });
	desk.tick("a", true);
	assert.equal(desk.shown().todo[0]?.done, true);
	desk.tick("a", false);
	assert.equal(desk.shown().todo[0]?.done, false);
	desk.tick("a", true);
	await within(() => told.length === 1);
	assert.match(told[0]!.text, /Plug the phone in/);
	assert.deepEqual(desk.shown().todo, []);
	assert.match(done(), /ticked by its person.*Plug the phone in/);
});

it("a check that is good says nothing, and its line leaves with its answer", async () => {
	const check = { run: "echo counted; echo 0", good: "^0$" };
	write({ waiting: [{ id: "a", what: "No address in the logs", on: "2027-01-08", check }] });
	desk.round(new Date("2027-01-08T08:00").getTime());
	await within(() => read().waiting.length === 0);
	assert.match(done(), /its check was good: 0/);
	assert.deepEqual(told, []);
});

it("a good check with something left to do tells it, and its line stays", async () => {
	write({ waiting: [{ id: "a", what: "No address", who: "Bea", check: { run: "true" }, next: "Tick the box" }] });
	desk.round();
	await within(() => told.length === 1);
	assert.match(told[0]!.text, /Tick the box/);
	assert.equal(desk.shown().waiting[0]?.bad, false);
	assert.notEqual(desk.shown().looked, null);
});

it("a check that turns bad is told once, not each time it stays so", async () => {
	write({
		waiting: [{ id: "a", what: "The night run", who: "Bea", check: { run: "echo broken; exit 2", every: 1 } }],
	});
	desk.round();
	await within(() => told.length === 1);
	assert.equal(told[0]?.session, MAIN);
	assert.match(told[0]!.text, /The night run.*error 2.*broken/s);
	assert.equal(desk.shown().waiting[0]?.bad, true);
	desk.round(Date.now() + 61_000);
	await new Promise((settled) => setTimeout(settled, 1_500));
	assert.equal(told.length, 1);
});

it("a check that can't start, or runs too long, is a bad one", async () => {
	write({ waiting: [{ id: "a", what: "Gone", who: "Bea", check: { run: "true", folder: join(home, "nowhere") } }] });
	desk.round();
	await within(() => told.length === 1);
	assert.match(told[0]!.text, /no folder/);
});

it("a script is shown at work, and its end told to who started it", async () => {
	const { script, log } = desk.run(APP, { title: "The tests", command: "echo all green; sleep 0.5", folder: root });
	assert.deepEqual(
		desk.shown().scripts.map(({ title, session, minutes, end }) => ({ title, session, minutes, end })),
		[{ title: "The tests", session: APP, minutes: 20, end: null }],
	);
	await within(() => told.length === 1);
	assert.equal(told[0]?.session, APP);
	assert.match(told[0]!.text, /The tests.*Ended well.*all green/s);
	assert.equal(desk.shown().scripts[0]?.end?.kind, "ended");
	assert.match(readFileSync(log, "utf8"), /all green/);
	const other = desk.run(APP, { title: "Long", command: "sleep 66.01", folder: root }).script;
	assert.notEqual(other, script);
	assert.equal(desk.stop(other), true);
	await within(() => told.length === 2);
	assert.match(told[1]!.text, /Stopped/);
	await within(() => desk.shown().scripts.length === 0);
});

it("a watch runs again and again, shown only once it takes a while", async () => {
	write({ watches: [{ id: "post", title: "The post", run: "sleep 3", every: 20 }] });
	desk.round();
	assert.deepEqual(desk.shown().scripts, []);
	await within(() => desk.shown().scripts.length === 1);
	assert.equal(desk.shown().scripts[0]?.every, 20);
	desk.round();
	await within(() => read().watches?.[0]?.last?.good === true);
	assert.deepEqual(told, []);
});

it("keeps words a session didn't take, for the main one or for later", async () => {
	deaf = [APP, MAIN];
	write({ todo: [{ id: "a", what: "Paint", tell: APP }] });
	desk.tick("a", true);
	await within(() => read().todo.length === 0);
	desk.close();
	assert.equal(readdirSync(join(home, "letters")).length, 1);
	deaf = [APP];
	open();
	desk.round();
	await within(() => told.length === 1);
	assert.equal(told[0]?.session, MAIN);
	assert.equal(readdirSync(join(home, "letters")).length, 0);
});

it("leaves a file it can't read as it is, and says why", () => {
	writeFileSync(file(), '{ "todo": [');
	desk.round();
	assert.notEqual(desk.shown().trouble, "");
	assert.throws(() => desk.add("waiting", wait({ who: "Bea" })), /mend it first/);
	assert.equal(readFileSync(file(), "utf8"), '{ "todo": [');
});

it("runs no command where it may not, and tells a checked line's day instead", async () => {
	desk.close();
	open(false);
	const check = { run: `touch ${join(home, "ran")}` };
	write({
		waiting: [{ id: "a", what: "Look at the logs", on: "2027-01-08", check }],
		watches: [{ id: "post", title: "The post", run: check.run, every: 1 }],
	});
	desk.round(new Date("2027-01-08T08:00").getTime());
	await within(() => told.length === 1);
	assert.match(told[0]!.text, /Look at the logs/);
	assert.deepEqual(read().waiting[0]?.check, check);
	assert.throws(() => desk.run(APP, { title: "x", command: check.run, folder: root }), /runs no commands/);
	assert.throws(() => desk.add("waiting", wait({ who: "Bea", check })), /runs no commands/);
	assert.throws(() => desk.change({ line: "a", check }), /runs no commands/);
	await new Promise((settled) => setTimeout(settled, 500));
	assert.equal(existsSync(join(home, "ran")), false);
});
