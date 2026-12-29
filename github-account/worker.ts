// The session's part. A session's commands are started by its worker, a process of its own, with the worker's
// environment: the account's variables are put there, so they reach this session's commands and no other's. The choice
// is kept in the session's own store.

import { homedir } from "node:os";
import { join } from "node:path";
import {
	contribute,
	defineFacet,
	invalid,
	method,
	nul,
	obj,
	str,
	union,
	untilAborted,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import {
	admitBySessionAccess,
	defineExtension,
	hook,
	ToolTask,
	WorkerRuntime,
} from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, HeldThings, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { accountsOf, type Variables } from "./accounts.ts";
import { Environment } from "./environment.ts";
import { SessionGithub, Shown } from "./own.ts";
import { githubAccountPlugin } from "./plugin.ts";

/** How long a tool waits for the account when something is wrong with it: it then runs as Pi's own. */
const WAIT_MS = 15_000;
const NONE: Variables = new Map();

/** The account a person picked for the session (`null`: none, it goes by its folder). */
const Choice = githubAccountPlugin.document("choice", {
	schema: obj({ account: union([nul(), str()]) }),
	version: 1,
	persist: true,
	initial: () => ({ account: null }),
	checkpointWhen: () => true,
});

const SessionAccount = githubAccountPlugin.local("account", {
	version: 1,
	params: {},
	members: { shown: union([nul(), Shown]), pick: method(obj({ account: str() })) },
});

export default defineFacet((host, self) => {
	/** Settles once the account in use is the one of the choice and the folder as they are now. */
	let settled: (() => Promise<void>) | undefined;
	const live = Promise.withResolvers<void>();

	host.serve(SessionAccount, (_params, self) => {
		const { dir } = self.registry(WorkerRuntime).value;
		const settings = self.registry(SessionSettings);
		const held = self.registry(HeldThings);
		const choice = self.document(Choice);
		const shown = self.writable<Shown | null>(null);
		const environment = new Environment(process.env);

		/**
		 * The session's folder; `null` where it works on no machine or on another than Pi's, which has none of these
		 * accounts; `undefined` while nobody says, at the start and for a moment of a reload: what is set then stays.
		 */
		const folderNow = (): string | null | undefined => {
			const now = settings.value;
			if (now?.known !== true || !held.value) return undefined;
			const at = now.conversations.get(now.main)?.location ?? now.location;
			const things = [...held.value.things.values()].flat();
			const here = things.some(({ thing, kind }) => kind === ThisDevice.name && thing === at?.machine);
			return here && at ? at.folder : null;
		};

		let done: string | undefined;
		let line: Promise<void> = Promise.resolve();
		const settle = async () => {
			const folder = folderNow();
			const chosen = choice.value.account;
			const now = JSON.stringify([folder, chosen]);
			if (folder === undefined || now === done) return;
			const accounts = folder === null ? undefined : await accountsOf({ home: homedir(), env: environment.before });
			if (folder === null || accounts === undefined || accounts.all.length < 2) {
				environment.put(NONE);
				shown.set(null);
			} else {
				const folders = await accounts.of(folder);
				const used = accounts.all.find(({ name }) => name === chosen) ?? folders;
				environment.put(
					used === undefined ? NONE : await accounts.variables(used, join(dir, "github-account.gitconfig")),
				);
				shown.set({ accounts: [...accounts.all], used: used?.name ?? null, folders: folders?.name ?? null });
			}
			done = now;
		};
		const look = (): Promise<void> => {
			line = line.then(settle).catch(() => {
				// Nothing of what went wrong is told: it may hold what a program printed.
				console.warn("github-account: the session's GitHub account could not be set");
			});
			return line;
		};

		self.onLive(async (ctx) => {
			const watches = [await settings.watch(ctx), await held.watch(ctx)];
			settled = look;
			live.resolve();
			try {
				for (const watch of watches) watch.start(async () => void look());
				void look();
				await untilAborted(ctx);
			} finally {
				settled = undefined;
				for (const watch of watches) await watch.stop();
				await line;
				environment.put(NONE);
			}
		});
		return {
			shown: self.derive([shown], ([now]) => now),
			pick: async ({ account }, ctx) => {
				if (shown.value?.accounts.some(({ name }) => name === account) !== true)
					throw invalid("args", "github-account: no such account here");
				await choice.change((draft) => {
					draft.account = account;
				}, ctx);
				await look();
				return null;
			},
		};
	});
	// Held as long as the worker runs, whether a page is open or not.
	contribute(host, githubAccountPlugin.id("held"), (part) => {
		part.get(SessionAccount, {});
	});
	host.serve(
		SessionGithub,
		(_params, _principal, _admitted, self) => {
			const account = self.get(SessionAccount, {});
			return {
				shown: () => self.derive([account.shown], ([now]) => now),
				pick: (picked, ctx) => account.pick(picked, ctx),
			};
		},
		{ admit: admitBySessionAccess(SessionGithub) },
	);
	// A run goes on by itself when Pi starts again: no tool starts before the account is there, nor after a move to
	// another folder before its account is.
	const gate = hook(ToolTask, {
		beforeTool: async () => {
			let timer: ReturnType<typeof setTimeout> | undefined;
			const late = new Promise<void>((resolve) => {
				timer = setTimeout(resolve, WAIT_MS);
			});
			await Promise.race([live.promise.then(() => settled?.()), late]);
			clearTimeout(timer);
			return undefined;
		},
	});
	self.contribute(HarnessPlugins, [defineExtension({ name: githubAccountPlugin.id("gate"), hooks: [gate] })]);
});
