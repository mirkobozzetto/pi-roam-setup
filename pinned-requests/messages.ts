// The pinned line's texts.

import { pinnedRequestsPlugin } from "./plugin.ts";

export const messages = pinnedRequestsPlugin.messages({
	en: {
		region: "Waiting for your answer",
		waiting: (count: number) => (count === 1 ? "Waiting for your answer" : `${count} waiting for your answer`),
		toCard: "Show in the conversation",
	},
	fr: {
		region: "En attente de votre réponse",
		waiting: (count: number) =>
			count === 1 ? "En attente de votre réponse" : `${count} en attente de votre réponse`,
		toCard: "Voir dans la discussion",
	},
});
