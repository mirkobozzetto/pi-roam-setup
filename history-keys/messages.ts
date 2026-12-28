// The commands' titles.

import { historyKeysPlugin } from "./plugin.ts";

export const messages = historyKeysPlugin.messages({
	en: { back: "Previous page", forward: "Next page" },
	fr: { back: "Page précédente", forward: "Page suivante" },
});
