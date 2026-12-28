// Asks for an account's usage while a page shows it, at most once in five minutes an account, however many pages. What
// goes wrong is no usage, never a line in a log: an error's text may repeat the request it came from.

import {
	BACKGROUND_CONTEXT,
	defineFacet,
	type Host,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	until,
} from "@earendil-works/pi-roam/v1";
import { ModelProvider, type ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { admitOwner, type InterfaceHolder, ServerRuntime, thingAs } from "@earendil-works/pi-roam/v1/server";
import { type Answer, askClaude } from "./claude.ts";
import { AccountUsage, type Usage } from "./own.ts";

const ASK_MS = 5 * 60_000;
/** Looked at more often than asked: a Mac that slept asks soon after it wakes. */
const LOOK_MS = 30_000;

/** An account's last answer and when to ask again: kept while the plugin runs, so opening a page asks nothing more. */
type Kept = { usage: Usage | null; askAt: number; asking: Promise<void> };

export default defineFacet((host) => {
	const accounts = new Map<ProviderId, Kept>();
	const keptOf = (provider: ProviderId): Kept => {
		const kept = accounts.get(provider) ?? { usage: null, askAt: 0, asking: Promise.resolve() };
		accounts.set(provider, kept);
		return kept;
	};
	host.serve(
		AccountUsage,
		({ provider }, _principal, _admitted, self) => {
			const runtime = self.registry(ServerRuntime);
			const asProvider = thingAs(self, ModelProvider);
			const kept = keptOf(provider);
			const shown = self.writable<Usage | null>(kept.usage);
			let open = true;
			const look = async () => {
				if (Date.now() >= kept.askAt) {
					kept.askAt = Date.now() + ASK_MS;
					kept.asking = ask(runtime.value.host, asProvider, provider).then(({ usage, waitMs }) => {
						kept.usage = usage;
						kept.askAt = Math.max(kept.askAt, Date.now() + waitMs);
					});
				}
				await kept.asking;
				if (open) shown.set(kept.usage);
			};
			self.open(
				async () => {
					void look();
					return setInterval(() => void look(), LOOK_MS);
				},
				(timer) => {
					open = false;
					clearInterval(timer);
				},
			);
			return { usage: self.derive([shown], ([now]) => now) };
		},
		{ admit: admitOwner },
	);
});

const NOTHING: Answer = { usage: null, waitMs: 0 };

/** Never rejects. Only an Anthropic provider signed in with an account has such limits: nothing is asked for another. */
async function ask(
	host: Host<PiRoamPrincipal>,
	asProvider: InterfaceHolder<typeof ModelProvider>,
	provider: ProviderId,
): Promise<Answer> {
	try {
		const token = await host.root(async (ctx) => {
			const held = await asProvider({ workspace: PI_WORKSPACE, thing: provider }, ctx);
			const info = await until(held.info, () => true, ctx);
			if (info.providerType !== "anthropic" || info.method !== "oauth") return undefined;
			return (await held.authorize?.({}, ctx))?.auth.apiKey;
		}, BACKGROUND_CONTEXT);
		return token === undefined ? NOTHING : await askClaude(token);
	} catch {
		return NOTHING;
	}
}
