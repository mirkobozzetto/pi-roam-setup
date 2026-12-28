// The model a session runs on, whose account it is, and its logo: the same in the tabs and in the sidebar. For a model of
// a compatible endpoint, a local one, also whose model it is and whether the session is private.
//
// The model comes from the session's agent thing, which the server serves from its own rows: holding it starts no
// session's worker and opens no transcript.

import {
	type KindName,
	nul,
	obj,
	opt,
	sessionOf,
	str,
	type ThingListRow,
	union,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { builtInKindOf, CompatibleKind, ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import { AutoAwesomeIcon, plugin, usePageSlot, useThings, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { ProviderMark } from "@earendil-works/pi-roam/v1/web/providers";
import { useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { useEffect, useMemo } from "react";
import { ClaudeMark, QwenMark } from "./brand-marks.tsx";
import { familyOf } from "./families.ts";
import styles from "./web.module.css";

const ANTHROPIC = "pi.providers.anthropic";
const MODEL_PROVIDERS = { kind: ModelProvider };
const NO_PROVIDERS: readonly ThingListRow[] = [];

export type Account = { readonly kind: KindName; readonly name: string; readonly model?: string };

/** The accounts the sessions of `place` may use, one list for all of them; `undefined` while it loads. */
export function useProviders(place: WorkspaceId): readonly ThingListRow[] | undefined {
	const listed = useThings(place, MODEL_PROVIDERS);
	return listed.kind === "loading" ? undefined : listed.kind === "ready" ? listed.rows : NO_PROVIDERS;
}

/** Whose logo a session had last, on this device: drawn at once at the next load, so the names don't move when it answers. */
const KeptAccount = plugin("mirko.session-tabs").pageSlot<Account | null>("account", {
	initial: null,
	stored: { version: 1, schema: union([obj({ kind: str<KindName>(), name: str(), model: opt(str()) }), nul()]) },
});

/** The model `session` runs on and its account among `providers`: the one it had last while they load. */
export function useAccount(
	session: WorkspaceId,
	providers: readonly ThingListRow[] | undefined,
): { readonly choice: ModelChoice | undefined; readonly account: Account | undefined } {
	const { loading, choice } = useModelInUse(session);
	const [kept, setKept] = usePageSlot(KeptAccount, session);
	const found = providers?.find(({ thing }) => thing === choice?.provider);
	const settled = !loading && providers !== undefined;
	const { kind, name } = found ?? {};
	const model = choice?.model;
	const now = useMemo(
		() => (kind === undefined || name === undefined || model === undefined ? null : { kind, name, model }),
		[kind, name, model],
	);
	useEffect(() => {
		if (settled) setKept(now);
	}, [settled, now, setKept]);
	return { choice, account: (settled ? now : kept) ?? undefined };
}

/** Whether a session runs on a local model: one of a compatible endpoint, Pi's kind for a server at an address. */
export function isLocal(account: Account | undefined): boolean {
	return account?.kind === CompatibleKind.name;
}

export type Privacy = "private" | "public";

const INFO = ["info"] as const;

/**
 * Whether `session` is private, for one on a local model only: what the Private switch of its Share says, read live;
 * `undefined` for any other session, and until it is known.
 */
export function usePrivacy(session: WorkspaceId, account: Account | undefined): Privacy | undefined {
	const local = isLocal(account);
	const place = useWorkspace(local ? session : undefined, INFO);
	if (!local || place.kind !== "ready" || !place.held.data.info.present) return undefined;
	return place.held.data.info.private ? "private" : "public";
}

/** The account's logo; for a compatible endpoint, whose mark in Pi is a letter, its model's. */
export function AccountLogo({ account }: { readonly account: Account | undefined }) {
	if (account === undefined) return null;
	return (
		<span className={styles.logo}>
			{isLocal(account) ? (
				<ModelMark model={account.model ?? account.name} />
			) : account.kind === ANTHROPIC ? (
				<ClaudeMark name={account.name} />
			) : (
				<ProviderMark kind={account.kind} labelled name={account.name} size="var(--logo-size)" />
			)}
		</span>
	);
}

/** The logo of who made `model`, sparkles where its name doesn't say. */
function ModelMark({ model }: { readonly model: string }) {
	const family = familyOf(model);
	if (family === "qwen") return <QwenMark name={model} />;
	const kind = family && builtInKindOf(family)?.name;
	return kind === undefined ? (
		<AutoAwesomeIcon aria-label={model} data-provider-mark="ai" />
	) : (
		<ProviderMark kind={kind} labelled name={model} size="var(--logo-size)" />
	);
}

const MODEL = ["main", "model", "settings"] as const;

/** The model the session's main conversation runs on: its own choice, else the session's; none known: `undefined`. */
function useModelInUse(session: WorkspaceId): { readonly loading: boolean; readonly choice: ModelChoice | undefined } {
	const agent = useSessionAgent(sessionOf(session), MODEL);
	if (agent.kind !== "ready") return { loading: agent.kind === "loading", choice: undefined };
	const { main, model, settings } = agent.held.data;
	const own = settings.rows.find(({ conversation }) => conversation === main)?.model;
	return { loading: false, choice: own ?? model ?? undefined };
}
