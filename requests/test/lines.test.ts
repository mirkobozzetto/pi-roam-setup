// What the file may hold, the order it is shown in, and what is due when.
import assert from "node:assert/strict";
import { it } from "node:test";
import { type Book, EMPTY, hasCome, idFor, inOrder, isGood, problemOf, toCheck, toTell, type Wait } from "../lines.ts";

const at = (time: string) => new Date(time).getTime();
const wait = (line: Partial<Wait>): Wait => ({ id: "a", what: "Something", ...line }) as Wait;
const book = (waiting: readonly Wait[], more: Partial<Book> = {}): Book => ({
	...EMPTY,
	waiting: [...waiting],
	...more,
});
const MINUTE = 60_000;

it("takes an empty file and a whole one", () => {
	assert.equal(problemOf(EMPTY), undefined);
	const whole = {
		tickets: "https://example.com/",
		todo: [{ id: "paint", what: "Buy the paint", why: "At the shop", since: "2027-01-02" }],
		waiting: [
			wait({ who: "Bea", ticket: "G-1" }),
			wait({ id: "b", on: "2027-01-08", at: "09:00", check: { run: "true", good: "^0$" } }),
			wait({ id: "c", once: "The spring" }),
		],
		watches: [{ id: "post", title: "The post", run: "true", every: 20 }],
	};
	assert.equal(problemOf(whole), undefined);
});

it("refuses what it could not follow, naming the line", () => {
	for (const [problem, value] of [
		[/two lines/, book([wait({ who: "Bea" }), wait({ who: "Ann" })])],
		[/waits for nothing/, book([wait({})])],
		[/with no day/, book([wait({ who: "Bea", at: "09:00" })])],
		[/2027-02-31 is no day/, book([wait({ on: "2027-02-31" })])],
		[/no regular expression/, book([wait({ who: "Bea", check: { run: "true", good: "(" } })])],
		[/waiting\/0/, { todo: [], waiting: [{ id: "a", who: "Bea", what: "x", wen: "typo" }] }],
		[/./, []],
	] as const)
		assert.match(problemOf(value) ?? "none", problem);
});

it("shows people first, the longest wait on top, then days, then what has no date", () => {
	const ids = inOrder([
		wait({ id: "spring", once: "The spring" }),
		wait({ id: "late", on: "2027-01-25" }),
		wait({ id: "nine", on: "2027-01-04", at: "09:00" }),
		wait({ id: "morning", on: "2027-01-04" }),
		wait({ id: "new", who: "Ann", since: "2026-12-28" }),
		wait({ id: "someday", who: "Cy" }),
		wait({ id: "old", who: "Bea", since: "2026-12-18" }),
	]).map(({ id }) => id);
	assert.deepEqual(ids, ["old", "new", "someday", "morning", "nine", "late", "spring"]);
});

it("tells of a day once, from eight or from its time", () => {
	const line = wait({ on: "2027-01-04" });
	assert.equal(hasCome(line, at("2027-01-04T07:59")), false);
	assert.equal(hasCome(line, at("2027-01-04T08:00")), true);
	assert.equal(hasCome({ ...line, at: "09:30" }, at("2027-01-04T09:00")), false);
	const now = at("2027-01-05T10:00");
	assert.equal(toTell(book([line]), now).length, 1);
	assert.equal(toTell(book([{ ...line, told: true }]), now).length, 0);
	assert.equal(toTell(book([wait({ who: "Bea" })]), now).length, 0);
	assert.equal(toTell(book([{ ...line, check: { run: "true" } }]), now).length, 0);
});

it("checks from a line's day on, once or again and again", () => {
	const now = at("2027-01-08T09:00");
	const ids = (...waiting: Wait[]) => toCheck(book(waiting), now).map(({ id }) => id);
	const last = (minutes: number) =>
		({ at: now - minutes * MINUTE, good: true, text: "" }) as NonNullable<Wait["last"]>;
	assert.deepEqual(ids(wait({ on: "2027-01-09", check: { run: "x" } })), []);
	assert.deepEqual(ids(wait({ on: "2027-01-08", check: { run: "x" } })), ["a"]);
	assert.deepEqual(ids(wait({ on: "2027-01-08", check: { run: "x" }, last: last(999) })), []);
	assert.deepEqual(ids(wait({ who: "Bea", check: { run: "x", every: 20 }, last: last(19) })), []);
	assert.deepEqual(ids(wait({ who: "Bea", check: { run: "x", every: 20 }, last: last(20) })), ["a"]);
	const watch = { id: "post", title: "The post", run: "x", every: 20 };
	assert.deepEqual(toCheck({ ...EMPTY, watches: [watch] }, now)[0], { ...watch, tell: undefined });
});

it("a check is good with code 0 and what it should print", () => {
	assert.equal(isGood({}, 0, ""), true);
	assert.equal(isGood({}, 1, ""), false);
	assert.equal(isGood({}, null, ""), false);
	assert.equal(isGood({ good: "^0$" }, 0, "counted\n0\n"), true);
	assert.equal(isGood({ good: "^0$" }, 0, "10\n"), false);
	assert.equal(isGood({ good: "^0$" }, 1, "0\n"), false);
});

it("makes a short id of a line's words", () => {
	assert.equal(idFor("Répondre à Béa, avant lundi !", new Set()), "repondre-a-bea-avant-lundi");
	assert.equal(idFor("Paint", new Set(["paint", "paint-2"])), "paint-3");
	assert.equal(idFor("!?", new Set()), "line");
});
