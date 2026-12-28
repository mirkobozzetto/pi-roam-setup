// What Claude Code's own `/usage` asks Anthropic. The address isn't documented: an answer of another shape is no usage.

import type { EpochMs } from "@earendil-works/pi-roam/v1";
import type { Limit, Usage } from "./own.ts";

const ADDRESS = "https://api.anthropic.com/api/oauth/usage";
const LONGEST_MS = 20_000;

/** An answer: the usage (`null`: none in it, or a refusal), and how long Anthropic asks to wait (0: it doesn't). */
export type Answer = { readonly usage: Usage | null; readonly waitMs: number };

/** Asks with an account's access token, which goes to this address only. */
export async function askClaude(token: string): Promise<Answer> {
	const response = await fetch(ADDRESS, {
		headers: { authorization: `Bearer ${token}`, "anthropic-beta": "oauth-2025-04-20", accept: "application/json" },
		redirect: "error",
		signal: AbortSignal.timeout(LONGEST_MS),
	});
	if (response.ok) return { usage: usageOf(await response.json()), waitMs: 0 };
	return { usage: null, waitMs: Number(response.headers.get("retry-after")) * 1000 || 0 };
}

function usageOf(answer: unknown): Usage | null {
	const { five_hour, seven_day } = record(answer);
	const session = limitOf(five_hour);
	return session === null ? null : { session, week: limitOf(seven_day) };
}

function limitOf(value: unknown): Limit | null {
	const { utilization, resets_at } = record(value);
	if (typeof utilization !== "number" || !Number.isFinite(utilization)) return null;
	const at = typeof resets_at === "string" ? Date.parse(resets_at) : Number.NaN;
	return {
		used: Math.round(Math.min(100, Math.max(0, utilization))),
		resetsAt: Number.isNaN(at) ? null : (at as EpochMs),
	};
}

function record(value: unknown): Record<string, unknown> {
	return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}
