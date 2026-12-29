// What a session's agents do with Requests: put in what only a person can do and what is waited for, take it out, and
// run what takes long beside the conversation, which stays free meanwhile. The server decides, and keeps it all.

import { resolve } from "node:path";
import { bool, type Context, contribute, defineFacet, forbidden, obj, str } from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { type ConversationId, chord, defineExtension } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	HarnessPlugins,
	HeldThings,
	SessionHarness,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { runsCommands } from "./commands.ts";
import { LineId, Words } from "./lines.ts";
import { AgentsDesk, Changes, Listed, NewTodo, NewWait, Run } from "./own.ts";
import { requestsPlugin } from "./plugin.ts";

const NAMESPACE = "mirko__requests";
const named = (verb: string) => `${NAMESPACE}__${verb}`;

const DESCRIPTION =
	"Requests: the tab where people see what waits. Put in what only a person can do and what you wait for, and run a " +
	"long script beside the conversation.";
const INSTRUCTIONS =
	"Write to people in their language, in short plain words. A question is asked as ever, it shows there by itself. " +
	"What is settled is taken out at once (settle). You are told a line's day, a check that is not good, a line a " +
	"person ticked and a script's end: wait for none of them in a call.";

const LINE = obj({ line: LineId });

export default defineFacet((host) => {
	contribute(host, requestsPlugin.id("agent"), (self) => {
		const harness = self.registry(SessionHarness);
		const held = self.registry(HeldThings);

		/** The conversation's folder on the machine Pi runs on; refused to one that runs no command there. */
		const folderOf = async (conversation: ConversationId, context: Context): Promise<string> => {
			const open = harness.value;
			const at = await open?.location(conversationKey(conversation), context);
			const things = [...(held.value?.things.values() ?? [])].flat();
			const here = things.some(({ thing, kind }) => thing === at?.machine && kind === ThisDevice.name);
			if (at === undefined || !here || (await open?.env(at, context)) === undefined)
				throw forbidden("requests: this conversation runs no commands on the machine Pi runs on");
			return at.folder;
		};
		const checkOf = async <T extends { readonly check?: { readonly folder?: string } }>(
			line: T,
			conversation: ConversationId,
			context: Context,
		): Promise<T> => {
			if (line.check === undefined) return line;
			const folder = await folderOf(conversation, context);
			return { ...line, check: { ...line.check, folder: resolve(folder, line.check.folder ?? ".") } };
		};

		const tools = [
			defineTool({
				name: named("todo"),
				description:
					"Puts in something only a person can do, under To do. Answers `{ line }`. You are told when it is ticked.",
				parameters: NewTodo,
				structuredOutputSchema: LINE,
				execute: async (line, _api, context) =>
					answered(await chord(async (ctx) => (await ctx.get(AgentsDesk, {})).todo(line, ctx), context)),
			}),
			defineTool({
				name: named("wait"),
				description:
					"Puts in something waited for, under Waiting: give `who`, `on` or `once`. Answers `{ line }`. You are " +
					"told on its day.",
				parameters: NewWait,
				structuredOutputSchema: LINE,
				execute: async (line, api, context) => {
					const checked = await checkOf(line, api.conversationId, context);
					return answered(await chord(async (ctx) => (await ctx.get(AgentsDesk, {})).wait(checked, ctx), context));
				},
			}),
			defineTool({
				name: named("change"),
				description:
					`Changes the given parts of a line (\`line\` from ${named("list")}); "" takes a part away. Another day ` +
					"or check starts anew.",
				parameters: Changes,
				structuredOutputSchema: obj({}),
				execute: async (changes, api, context) => {
					const checked = await checkOf(changes, api.conversationId, context);
					await chord(async (ctx) => (await ctx.get(AgentsDesk, {})).change(checked, ctx), context);
					return answered({});
				},
			}),
			defineTool({
				name: named("settle"),
				description: `Takes a line out (\`line\` from ${named("list")}), with why. Both are kept in a file beside.`,
				parameters: obj({ line: LineId, why: Words }),
				structuredOutputSchema: obj({}),
				execute: async (settled, _api, context) => {
					await chord(async (ctx) => (await ctx.get(AgentsDesk, {})).settle(settled, ctx), context);
					return answered({});
				},
			}),
			defineTool({
				name: named("list"),
				description:
					"Lists every line of To do and Waiting, of all projects, with its details and last check, and the " +
					"scripts at work. Long: return only what you need.",
				parameters: obj({}),
				structuredOutputSchema: Listed,
				replay: "safe",
				execute: async (_args, _api, context) =>
					answered(await chord(async (ctx) => (await ctx.get(AgentsDesk, {})).list({}, ctx), context)),
			}),
			defineTool({
				name: named("run"),
				description:
					"Runs a shell command that takes long (tests, a build) beside the conversation, shown to people under " +
					"Scripts at work with a Stop. Answers `{ script, log }` at once: end your turn, a message brings its end " +
					"and the last it printed. It stops at `minutes`, with all it started.",
				parameters: Run,
				structuredOutputSchema: obj({ script: str(), log: str() }),
				execute: async (run, api, context) => {
					const folder = resolve(await folderOf(api.conversationId, context), run.folder ?? ".");
					return answered(
						await chord(async (ctx) => (await ctx.get(AgentsDesk, {})).run({ ...run, folder }, ctx), context),
					);
				},
			}),
			defineTool({
				name: named("stop"),
				description: `Stops a script (\`script\` from ${named("run")} or ${named("list")}) with all it started.`,
				parameters: obj({ script: str() }),
				structuredOutputSchema: obj({ stopped: bool() }),
				execute: async (stopped, _api, context) =>
					answered(await chord(async (ctx) => (await ctx.get(AgentsDesk, {})).stop(stopped, ctx), context)),
			}),
		];
		self.contribute(HarnessPlugins, [
			defineExtension({
				name: requestsPlugin.id("tools"),
				namespace: { name: NAMESPACE, description: DESCRIPTION, instructions: INSTRUCTIONS },
				tools: runsCommands() ? tools : tools.filter(({ name }) => name !== named("run")),
			}),
		]);
	});
});
