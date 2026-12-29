// A throwaway Pi on a machine with made-up GitHub accounts, two projects in the folder of one each, and sessions whose
// agent runs real commands there.

import { cp, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	uuidv7,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	DESKTOP,
	ids,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { SessionGithub } from "../own.ts";
import { machine } from "./fakes.ts";

const folder = (name: string) => fileURLToPath(new URL(`../../${name}/`, import.meta.url));
/** Where its screenshots go: not into the folder, which the Pi watches. */
export const SHOTS = join(process.env.SHOTS_DIR ?? tmpdir(), "github-account");

export type World = Awaited<ReturnType<typeof world>>;

export async function world(
	options: {
		readonly viewport?: Viewport;
		readonly colorScheme?: "light" | "dark";
		readonly profiles?: readonly string[];
	} = {},
) {
	const { root, env } = await machine(await mkdtemp(join(tmpdir(), "github-account-")), options);
	// The Pi and its sessions' workers take them from here.
	for (const name of Object.keys(process.env))
		if (/^(GH_|GITHUB_|GIT_CONFIG_|HOP_)/.test(name)) delete process.env[name];
	Object.assign(process.env, env);
	const page = await openPage(
		{
			plugins: [folder("account-switch"), folder("usage-gauge"), TEST_MODEL_PROVIDER],
			leaveOut: ["onboarding"],
			viewport: options.viewport ?? DESKTOP,
			colorScheme: options.colorScheme ?? "light",
			as: (server, ctx) => owner(server, ctx),
			ownServer: "its workers have an environment of their own",
		},
		context,
	);
	let { server } = page;
	// As a person installs it, so that it can be switched off.
	await cp(folder("github-account"), join(server.userRoot, "github-account"), {
		recursive: true,
		filter: (path) => !/\/(test|docs)$/.test(path),
	});
	await server.apply(context);
	const by = { kind: "person", person: page.as.person } as const;
	const asServer = <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => server.host.root(fn, context);
	const asPerson = async <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
		(await server.client(page.as, context)).root(fn, context);
	const model = async (workspace: WorkspaceId, name: string, script: string[]) => ({
		provider: await testModelProvider(server, { workspace, by: page.as, name, script }, context),
		model: ids.model("faux-thinking"),
		thinking: "high" as const,
	});
	return {
		browser: page.browser,
		/** The machine's folder: `work` and `home` in it are an account's each. */
		root,
		server: () => server,
		/** A project in `folder` of the machine. */
		project: (name: string, folder: string) =>
			asServer(async (ctx) => {
				const things = await ctx.get(Things, {});
				const input = { folder: ids.folder(join(root, folder)) };
				const made = { workspace: await things.pi({}, ctx), name, input, by };
				return (await makeWorkspace(things, Project, made, ctx)).workspace;
			}),
		/** A session whose agent runs `commands` one after the other, one each time it is told to go. */
		session: async (workspace: WorkspaceId, name: string, commands: readonly string[] = []) => {
			const script = commands.flatMap((command) => {
				const marked = `at=$RANDOM$RANDOM; echo "<$at>$(${command})</$at>"`;
				return [
					callAnswer("codemode", { code: `return tools.bash({ command: ${JSON.stringify(marked)} })` }),
					"Done.",
				];
			});
			const mine = await model(workspace, "Claude Home", script);
			await model(workspace, "Claude Work", []);
			return asServer(async (ctx) => {
				const made = { workspace, name, input: { model: mine }, by };
				return sessionOf((await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, made, ctx)).workspace);
			});
		},
		/** Tells `session`'s agent to go; answers what its command printed. */
		go: (session: SessionId): Promise<string> =>
			asPerson(async (ctx) => {
				const feed = await ctx.get(AgentConversation, { session, conversation: await mainOf(session, ctx) });
				const { view } = withTicks(feed, "read")!;
				const printed = (now: unknown) =>
					new Map([...JSON.stringify(now).matchAll(/<(\d+)>(.*?)<\/\1>/g)].map(([, at, text]) => [at, text]));
				const before = printed(await until(view, (now) => now !== null, within("the conversation", ctx)));
				const added = (now: unknown) => [...printed(now)].find(([at]) => !before.has(at))?.[1];
				await withTicks(feed, "send")!.submit({ parts: ["Go."], whenBusy: "followUp", requestId: uuidv7() }, ctx);
				const over = (now: unknown) => added(now) !== undefined && !JSON.stringify(now).includes('"run":{');
				return added(await until(view, over, within("the command", ctx)))!.trim();
			}),
		/** The account in use, as the page is told. */
		used: (session: SessionId) =>
			asPerson(async (ctx) => {
				const { shown } = withTicks(await ctx.get(SessionGithub, { session }), "configure")!;
				return (await until(shown, (now) => now !== null, within("the account", ctx)))!.used;
			}),
		turn: async (on: boolean) => {
			const { value: runtime } = await server.host.registry(ServerRuntime, context);
			const request = { plugins: ["mirko.github-account"], on };
			const answer = await runtime.plugins.change({ kind: "switch", request }, context);
			if (answer.kind === "refused") throw new Error(JSON.stringify(answer));
		},
		/** Another Pi on the same data: the page stays with the one that ended. */
		restart: async () => {
			server = await server.restart(context);
		},
		open: (session: SessionId) => page.open(`/at/w/${session}`),
		close: async () => {
			if (server !== page.server) await server.close(context);
			await page.close(context);
		},
	};
}

/** `session`'s main conversation, as the caller of `ctx` holds it. */
async function mainOf(session: SessionId, ctx: Ctx<PiRoamPrincipal>) {
	const things = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
	const [row] = (await until(things.list, (list) => list.rows.length > 0, within("the agent's row", ctx))).rows;
	const agent = await ctx.get(AgentKind.contract, { workspace: session, thing: idOf(AgentKind, row!)! });
	return (await until(agent.main, (key) => key !== null, within("the main conversation", ctx)))!;
}
