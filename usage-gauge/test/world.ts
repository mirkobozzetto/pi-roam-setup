// A throwaway Pi with one session, Claude accounts that sign in to nothing and Anthropic's usage answers made up here.

import { cp, mkdtemp, readdir, readFile, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type KindName,
	type PiRoamPrincipal,
	sessionOf,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import type { ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	DESKTOP,
	ids,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const ACCOUNT_SWITCH = fileURLToPath(new URL("../../account-switch/", import.meta.url));
/** Where its screenshots go: not into the folder, which the Pi watches. */
export const SHOTS = join(process.env.SHOTS_DIR ?? tmpdir(), "usage-gauge");

export type World = Awaited<ReturnType<typeof world>>;

/** `answers`: each Claude account's name with what Anthropic answers for it. A last account, "Other", isn't Claude's. */
export async function world(options: {
	readonly answers: Readonly<Record<string, () => Response>>;
	readonly colorScheme: "light" | "dark";
}) {
	const usage = usageAt(options.answers);
	const page = await openPage(
		{
			plugins: [ROOT, ACCOUNT_SWITCH, TEST_MODEL_PROVIDER, await claudeProvider()],
			leaveOut: ["onboarding"],
			viewport: DESKTOP,
			colorScheme: options.colorScheme,
			as: (server, ctx) => owner(server, ctx),
			ownServer: "it applies, and its requests are watched",
		},
		context,
	);
	const { server, browser } = page;
	const by = { kind: "person", person: page.as.person } as const;
	const asServer = <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => server.host.root(fn, context);
	const project = await asServer(async (ctx) => {
		const things = await ctx.get(Things, {});
		const input = { folder: ids.folder(server.home) };
		return (
			await makeWorkspace(things, Project, { workspace: await things.pi({}, ctx), name: "Garden", input, by }, ctx)
		).workspace;
	});
	const accounts: ProviderId[] = [];
	for (const name of Object.keys(options.answers)) {
		const kind = "try.claude.faux" as KindName;
		const input = { script: [name] };
		const made = await asServer(async (ctx) =>
			(await ctx.get(Things, {})).make({ kind, workspace: project, name, input, by }, ctx),
		);
		accounts.push(made.thing as string as ProviderId);
	}
	await testModelProvider(server, { workspace: project, by: page.as, name: "Other", script: ["Here."] }, context);
	const provider = accounts[0] as ProviderId;
	const model = { provider, model: ids.model("faux-thinking"), thinking: "high" } as const;
	const session = await asServer(async (ctx) =>
		sessionOf(
			(
				await makeWorkspace(
					await ctx.get(Things, {}),
					SessionWorkspace,
					{ workspace: project, name: "Gate", input: { model }, by },
					ctx,
				)
			).workspace,
		),
	);
	return {
		browser,
		server,
		/** The accounts asked for, in order. */
		asked: usage.asked,
		open: () => page.open(`/at/w/${session}`),
		close: async () => {
			usage.restore();
			await page.close(context);
		},
	};
}

/** Stands in for Anthropic's usage address: nothing asked there leaves this process. */
function usageAt(answers: Readonly<Record<string, () => Response>>) {
	const real = globalThis.fetch;
	const asked: string[] = [];
	globalThis.fetch = async (input, init) => {
		const { hostname, pathname } = new URL(input instanceof Request ? input.url : input);
		if (!hostname.endsWith("anthropic.com")) return real(input, init);
		if (pathname !== "/api/oauth/usage") throw new Error(`asked Anthropic for ${pathname}`);
		const name = decodeURIComponent(new Headers(init?.headers).get("authorization")?.split("secret-")[1] ?? "");
		asked.push(name);
		return answers[name]?.() ?? new Response(null, { status: 401 });
	};
	return {
		asked: asked as readonly string[],
		restore: () => {
			globalThis.fetch = real;
		},
	};
}

/** The test model provider again, as another plugin whose accounts say they are Claude's, each with a token of its own. */
async function claudeProvider(): Promise<string> {
	const copy = join(await realpath(await mkdtemp(join(tmpdir(), "usage-gauge-"))), "claude");
	await cp(TEST_MODEL_PROVIDER, copy, { recursive: true });
	for (const name of await readdir(copy)) {
		const source = await readFile(join(copy, name), "utf8");
		const edited = source
			.replaceAll("pi.test-model-provider", "try.claude")
			.replace("providerType: FAUX_PROVIDER,", 'providerType: "anthropic" as typeof FAUX_PROVIDER,')
			.replace('method: "api_key" as const', 'method: "oauth" as const')
			.replace(
				'apiKey: "test"',
				// biome-ignore lint/suspicious/noTemplateCurlyInString: the copy's code.
				'apiKey: `secret-${encodeURIComponent((await store.get({ thing }, ctx))[0] ?? "")}`',
			)
			.replace('"title"', '"version": "0.1.0",\n\t"title"');
		await writeFile(join(copy, name), edited);
	}
	return copy;
}
