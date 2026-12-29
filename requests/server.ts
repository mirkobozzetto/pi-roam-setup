// The server's part: the desk (`desk.ts`) on its folder, looked at every fifteen seconds; the page's hold of it, and
// the agents'. It runs whether a page is open or not, and wakes a session only when there is something to tell it.

import {
	allow,
	BACKGROUND_CONTEXT,
	constant,
	contribute,
	defineFacet,
	deny,
	forbidden,
	type Host,
	type PiRoamPrincipal,
	type SessionId,
	Workspace,
	type Writable,
} from "@earendil-works/pi-roam/v1";
import { admitOwner, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { runsCommands } from "./commands.ts";
import { Desk, homeFolder } from "./desk.ts";
import { AgentsDesk, RequestsDesk, type Shown } from "./own.ts";
import { requestsPlugin } from "./plugin.ts";

const ROUND_MS = 15_000;

export default defineFacet((host) => {
	const held = new Set<Writable<Shown>>();
	let pi: Host<PiRoamPrincipal> | undefined;
	let desk: Desk | undefined;
	const at = (): Desk => {
		if (desk === undefined) throw new Error("requests: starting, try again in a moment");
		return desk;
	};
	const changed = () => {
		if (desk === undefined) return;
		const shown = desk.shown();
		for (const each of held) if (JSON.stringify(each.value) !== JSON.stringify(shown)) each.set(shown);
	};

	contribute(host, requestsPlugin.id("rounds"), (self) => {
		const runtime = self.registry(ServerRuntime);
		self.open(
			async () => {
				pi = runtime.value.host;
				desk = new Desk({
					home: homeFolder(),
					commands: runsCommands(),
					changed,
					send: (session, text, id) => sendTo(pi!, session, text, id),
				});
				const round = () => {
					try {
						desk?.round();
					} catch (error) {
						console.warn(`requests: ${error instanceof Error ? error.message : error}`);
					}
				};
				round();
				return setInterval(round, ROUND_MS);
			},
			(timer) => {
				clearInterval(timer);
				desk?.close();
				desk = undefined;
			},
		);
		return {};
	});

	host.serve(
		RequestsDesk,
		(_params, _principal, _admitted, self) => {
			const shown = self.writable<Shown>(desk?.shown() ?? NOTHING);
			self.open(
				async () => {
					held.add(shown);
					changed();
				},
				() => {
					held.delete(shown);
				},
			);
			return {
				shown: self.derive([shown], ([now]) => now),
				tick: async ({ line, done }) => {
					at().tick(line, done);
					return null;
				},
				stop: async ({ script }) => {
					at().stop(script);
					return null;
				},
			};
		},
		{ admit: admitOwner },
	);

	host.serve(
		AgentsDesk,
		(_params, _principal, { session }, self) => {
			const { info } = self.get(Workspace, { workspace: session });
			/**
			 * What a Private session knows stays in it: the lines are read by every other session's agents. The main one is
			 * let in, named by a person in the file: one with a role outside itself is always Private.
			 */
			const shared = () => {
				if (!info.value.present || (info.value.private && session !== at().main()))
					throw forbidden("requests: a Private session has no part in Requests, which every session reads");
				return at();
			};
			return {
				todo: async (line) => ({ line: shared().add("todo", { ...line, tell: session }) }),
				wait: async (line) => ({ line: shared().add("waiting", { ...line, tell: session }) }),
				change: async (changes) => {
					shared().change(changes);
					return null;
				},
				settle: async ({ line, why }) => {
					shared().settle(line, why);
					return null;
				},
				list: async () => shared().list(session),
				run: async (script) => shared().run(session, script),
				stop: async ({ script }) => ({ stopped: shared().stop(script) }),
			};
		},
		{
			admit: (_params, principal) =>
				constant(
					principal.kind === "worker"
						? allow({ session: principal.session })
						: deny("requests: a session's agents only"),
				),
		},
	);
});

const NOTHING: Shown = { todo: [], waiting: [], scripts: [], main: null, looked: null, tickets: "", trouble: "" };

/** The id places the words once, also where the server stopped before it forgot them. */
async function sendTo(host: Host<PiRoamPrincipal>, session: SessionId, text: string, id: string): Promise<void> {
	await host.root(async (root) => {
		const control = await root.get(SessionControl, { session });
		const author = { kind: "plugin", plugin: requestsPlugin.name, name: "Requests" } as const;
		await control.send({ text, author, requestId: id }, root);
	}, BACKGROUND_CONTEXT);
}
