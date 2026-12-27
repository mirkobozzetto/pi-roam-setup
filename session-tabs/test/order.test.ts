// The order of the tabs alone: the main session, the order a person gave, then the oldest first.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { byOrder, isMain } from "../order.ts";

const row = (id: string, name: string) => ({ workspace: id as WorkspaceId, name });
const sorted = (rows: ReturnType<typeof row>[], order: string[] = []) =>
	rows.toSorted(byOrder(order as WorkspaceId[])).map(({ name }) => name);

it("takes a session whose name ends with main or principal as the main one", () => {
	for (const name of ["main", "Garden main", "GARDEN MAIN", "garden-main ", "principal", "Jardin principal"])
		assert.equal(isMain({ name }), true, name);
});

it("takes no other name for it", () => {
	for (const name of ["domain", "Garden domain", "remain", "main gate", "mainly", "principals", "", "maine"])
		assert.equal(isMain({ name }), false, name);
});

it("puts the main session first, then the oldest first", () => {
	const rows = [row("3", "Seeds"), row("4", "Garden main"), row("1", "Gate"), row("2", "Garden domain")];
	assert.deepEqual(sorted(rows), ["Garden main", "Gate", "Garden domain", "Seeds"]);
});

it("follows the order a person gave, a new session last and the main one still first", () => {
	const rows = [row("1", "Gate"), row("2", "Seeds"), row("3", "Pond"), row("4", "Garden main"), row("5", "New")];
	assert.deepEqual(sorted(rows, ["3", "1", "2", "4"]), ["Garden main", "Pond", "Gate", "Seeds", "New"]);
});
