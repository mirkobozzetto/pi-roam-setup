// What the page gets of an account: percentages and times, never its token.

import { EpochMs, int, nul, obj, Server, type Static, union } from "@earendil-works/pi-roam/v1";
import { ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { usageGaugePlugin } from "./plugin.ts";

/** A limit: the percent of it used, and when it starts again (`null`: not running). */
export const Limit = obj({ used: int({ min: 0, max: 100 }), resetsAt: union([nul(), EpochMs]) });
export type Limit = Static<typeof Limit>;

/** A Claude plan's five-hour and weekly limits. */
export const Usage = obj({ session: Limit, week: union([nul(), Limit]) });
export type Usage = Static<typeof Usage>;

/**
 * The usage of model provider `provider`, asked for while a page holds this. `null`: not asked yet, not a Claude
 * account, or it couldn't be read. Owners only.
 */
export const AccountUsage = usageGaugePlugin.remote("account", {
	version: 1,
	params: { provider: ProviderId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { usage: union([nul(), Usage]) },
});
