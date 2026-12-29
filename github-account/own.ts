// What the page gets of a session's GitHub account: names only, never a token or a secret.

import { arr, method, nul, obj, Session, SessionId, type Static, str, union } from "@earendil-works/pi-roam/v1";
import { githubAccountPlugin } from "./plugin.ts";

/** An account's name on this machine, and its GitHub login, which people read. */
const Account = obj({ name: str(), login: str() });

export const Shown = obj({
	accounts: arr(Account),
	/** The name of the one the session's commands work as (`null`: none is set, they are as Pi's own). */
	used: union([nul(), str()]),
	/** The name of the one of the session's folder. */
	folders: union([nul(), str()]),
});
export type Shown = Static<typeof Shown>;

/**
 * The GitHub account of `session`, on its worker, for whoever may change its model. `shown` is `null` where there is
 * nothing to choose: one account or none, or a session that works on another machine.
 */
export const SessionGithub = githubAccountPlugin.remote("session", {
	version: 1,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	state: { shown: union([nul(), Shown]) },
	methods: { pick: method(obj({ account: str() })) },
	ticks: { configure: { gives: ["shown", "pick"] } },
});
