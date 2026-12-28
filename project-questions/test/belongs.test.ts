// Which requests are a project's, and in which order: apart from the page and its Pi.
import assert from "node:assert/strict";
import { it } from "node:test";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type Asked, ofProject } from "../belongs.ts";

const GARDEN = "garden" as WorkspaceId;
const SESSIONS = new Set(["gate", "fence"] as WorkspaceId[]);

const request = (name: string, over: { session?: string; workspace?: string; available?: boolean } = {}) =>
	({
		request: name,
		workspace: over.workspace ?? over.session ?? "garden",
		available: over.available ?? true,
		...(over.session === undefined ? {} : { conversation: { session: over.session, key: "1", entry: "4" } }),
	}) as unknown as Asked;
const names = (newestFirst: readonly Asked[]) => ofProject(newestFirst, GARDEN, SESSIONS).map(({ request }) => request);

it("puts the oldest first", () => {
	assert.deepEqual(names([request("new", { session: "gate" }), request("old", { session: "fence" })]), ["old", "new"]);
});

it("leaves out another project's, and what the person may no longer see", () => {
	const elsewhere = request("bench", { session: "bench" });
	assert.deepEqual(names([elsewhere, request("hidden", { session: "gate", available: false })]), []);
});

it("goes by the session that asks, wherever the access it asks for is", () => {
	const outward = request("outward", { session: "gate", workspace: "workshop" });
	const inward = request("inward", { session: "bench", workspace: "garden" });
	assert.deepEqual(names([outward, inward]), ["outward"]);
});

it("goes by the place where no session asks", () => {
	const rows = [request("project"), request("session", { workspace: "fence" }), request("pi", { workspace: "pi" })];
	assert.deepEqual(names(rows), ["session", "project"]);
});
