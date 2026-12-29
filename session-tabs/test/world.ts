// A throwaway Pi with two projects, their sessions and a board, and its page. The accounts are entries of the test
// server's own models.json with a made-up key: their logos show, and nothing is ever sent to them.

import { copyFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	uuidv7,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { builtInKindOf, CompatibleKind, type ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	DESKTOP,
	ids,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	thingsStore,
	type Viewport,
	within,
} from "@earendil-works/pi-roam/v1/testing";

/** The plugin's folder. */
export const ROOT = fileURLToPath(new URL("../", import.meta.url));
/** Where its screenshots go: not into the folder, which the Pi watches. */
export const SHOTS = join(process.env.SHOTS_DIR ?? tmpdir(), "session-tabs");

/** The accounts a session may show, each with one of its models. */
const ACCOUNTS = { anthropic: "claude-opus-5-6", openai: "gpt-5.5", xai: "grok-4.6" } as const;
/** The models of the one compatible endpoint, a server that is not there. */
const LOCAL = { qwen: "qwen3:8b", mistral: "mistral-small3.2", house: "house-writer:7b" } as const;
export type AccountName = keyof typeof ACCOUNTS | keyof typeof LOCAL;
const isLocal = (name: AccountName): name is keyof typeof LOCAL => name in LOCAL;

export type World = Awaited<ReturnType<typeof world>>;

export async function world(
	options: {
		readonly viewport?: Viewport;
		readonly colorScheme?: "light" | "dark";
		readonly plugins?: readonly string[];
		readonly shipped?: readonly string[];
		readonly leaveOut?: readonly string[];
	} = {},
) {
	const page = await openPage(
		{
			plugins: [...(options.plugins ?? [ROOT]), TEST_MODEL_PROVIDER],
			...(options.shipped === undefined ? {} : { shipped: options.shipped }),
			leaveOut: ["onboarding", ...(options.leaveOut ?? [])],
			viewport: options.viewport ?? DESKTOP,
			colorScheme: options.colorScheme ?? "light",
			as: (server, ctx) => owner(server, ctx),
			ownServer: "its accounts come from a file of its own",
		},
		context,
	);
	const { server, browser } = page;
	const by = { kind: "person", person: page.as.person } as const;
	const asServer = <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => server.host.root(fn, context);
	const asPerson = async <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
		(await server.client(page.as, context)).root(fn, context);
	const entries = Object.keys(ACCOUNTS).map((name) => [name, { apiKey: "made-up" }]);
	const local = {
		baseUrl: "http://127.0.0.1:9/v1",
		api: "openai-completions",
		apiKey: "made-up",
		models: Object.values(LOCAL).map((id) => ({ id })),
	};
	await writeFile(
		join(server.dataDir, "models.json"),
		JSON.stringify({ providers: { ...Object.fromEntries(entries), "this-mac": local } }),
	);

	// Pi gives two of the plugin's keys to commands of its own: this file takes them back, as the README says to.
	await copyFile(join(ROOT, "../setup/keybindings.json"), join(server.dataDir, "keybindings.json"));

	/** The model of account `name`, once its entry was read. */
	const modelOf = (name: AccountName) =>
		asPerson(async (ctx) => {
			const kind = isLocal(name) ? CompatibleKind : builtInKindOf(name)!;
			const things = await ctx.get(ThingsList, { workspace: PI_WORKSPACE, kind: kind.name, from: "here" });
			const { rows } = await until(things.list, (list) => list.rows.length > 0, within(`the account ${name}`, ctx));
			const model = ids.model(isLocal(name) ? LOCAL[name] : ACCOUNTS[name]);
			return { provider: rows[0]!.thing as ProviderId, model, thinking: "high" } as const;
		});
	const choose = (session: SessionId, model: ModelChoice) =>
		asPerson(async (ctx) => {
			const { agent, main } = await agentOf(session, ctx);
			await withTicks(agent, "configure")!.setModel({ conversation: main, model }, ctx);
		});
	/** Makes a project, inside `within` if given. */
	const project = (name: string, within?: WorkspaceId) =>
		asServer(async (ctx) => {
			const things = await ctx.get(Things, {});
			const input = { folder: ids.folder(server.home) };
			const made = await makeWorkspace(
				things,
				Project,
				{ workspace: within ?? (await things.pi({}, ctx)), name, input, by },
				ctx,
			);
			return made.workspace;
		});
	return {
		page,
		browser,
		server,
		project,
		/** Makes a session named `name` in `workspace`, on `account`'s model if one is named. */
		session: async (workspace: WorkspaceId, name: string, account?: AccountName) => {
			const input = { model: account === undefined ? null : await modelOf(account) };
			return asServer(async (ctx) => {
				const things = await ctx.get(Things, {});
				return sessionOf(
					(await makeWorkspace(things, SessionWorkspace, { workspace, name, input, by }, ctx)).workspace,
				);
			});
		},
		/**
		 * Says `said` in `session`, answered with `script` of a test model, waits until the conversation holds `seen`, then
		 * shows it on `account`'s model: only then, so that no request of the run goes there.
		 */
		run: async (
			workspace: WorkspaceId,
			session: SessionId,
			{
				said,
				script,
				seen,
				account,
			}: Readonly<Record<"said" | "seen", string>> & {
				readonly script: string[];
				readonly account?: AccountName;
			},
		) => {
			const provider = await testModelProvider(server, { workspace, by: page.as, script }, context);
			await choose(session, { provider, model: ids.model("faux-1"), thinking: "off" });
			await asPerson(async (ctx) => {
				const feed = await ctx.get(AgentConversation, {
					session,
					conversation: (await agentOf(session, ctx)).main,
				});
				await withTicks(feed, "send")!.submit({ parts: [said], whenBusy: "steer", requestId: uuidv7() }, ctx);
				const holds = (view: unknown) => JSON.stringify(view)?.includes(seen) === true;
				await until(withTicks(feed, "read")!.view, holds, within(seen, ctx));
			});
			if (account !== undefined) await choose(session, await modelOf(account));
		},
		/** Puts `session`'s conversation on `account`'s model. */
		show: async (session: SessionId, account: AccountName) => choose(session, await modelOf(account)),
		/** Makes `workspace` Private or not, as the switch of its Share does. */
		setPrivate: (workspace: WorkspaceId, isPrivate: boolean) =>
			asPerson(async (ctx) => {
				const place = await ctx.get(Workspace, { workspace });
				await withTicks(place, "share")!.setPrivate({ private: isPrivate }, ctx);
			}),
		/** Makes a board, a widget living in `workspace` itself. */
		board: (workspace: WorkspaceId, name: string, html: string) =>
			asServer(async (ctx) =>
				makeThing(await ctx.get(Things, {}), WidgetKind, { workspace, name, input: { html }, by }, ctx),
			),
		/** Archives `session`, which is in `project`. */
		archive: (project: WorkspaceId, session: SessionId) =>
			asPerson(async (ctx) => {
				const place = await ctx.get(Workspace, { workspace: project });
				await withTicks(place, "move")!.archiveWorkspace({ workspace: session, archived: true }, ctx);
			}),
		/** Waits until the server holds `session` archived, or live again. */
		archived: async (session: SessionId, is: boolean) => {
			const store = await thingsStore(server.host, context);
			while (((await store.workspace(session, context))?.archivedAt ?? 0) > 0 !== is)
				await new Promise((done) => setTimeout(done, 50));
		},
		/** Drags a session, or a project in the sidebar, to just before `other`; `held` runs before the drop. */
		dragBefore: async (
			where: "tabs" | "sidebar",
			session: WorkspaceId,
			other: WorkspaceId,
			held?: () => Promise<void>,
		) => {
			const mark = where === "tabs" ? "data-session-tab" : "data-coding-row";
			const steps = (types: readonly string[]) =>
				browser.evaluate(`(() => {
					const at = (id) => document.querySelector('[${mark}="' + id + '"]');
					const data = (window.dragged ??= new DataTransfer());
					for (const type of ${JSON.stringify(types)}) {
						const on = at(type === "dragstart" ? "${session}" : "${other}");
						const { left, top } = on.getBoundingClientRect();
						on.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data,
							clientX: left + 2, clientY: top + 2 }));
					}
				})()`);
			await steps(["dragstart", "dragover"]);
			await browser.wait("document.querySelector('[data-session-drop]') !== null");
			await held?.();
			await steps(["drop"]);
		},
		open: (session: SessionId) => page.open(`/at/w/${session}`),
		close: () => page.close(context),
	};
}

/** `session`'s agent and its main conversation, as the caller of `ctx` holds them. */
async function agentOf(session: SessionId, ctx: Ctx<PiRoamPrincipal>) {
	const things = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
	const [row] = (await until(things.list, (list) => list.rows.length > 0, within("the agent's row", ctx))).rows;
	const agent = await ctx.get(AgentKind.contract, { workspace: session, thing: idOf(AgentKind, row!)! });
	const main = (await until(agent.main, (key) => key !== null, within("the main conversation", ctx)))!;
	return { agent, main };
}
