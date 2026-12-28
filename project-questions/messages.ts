// The tab's and its page's texts.

import { projectQuestionsPlugin } from "./plugin.ts";

export const messages = projectQuestionsPlugin.messages({
	en: {
		questions: "Questions",
		waiting: (count: number) => `Questions, ${count} waiting for your answer`,
		subtitle: "What this project's sessions ask you, the oldest first",
		none: "Nothing is waiting for your answer.",
		unnamed: "New session",
	},
	fr: {
		questions: "Questions",
		waiting: (count: number) => `Questions, ${count} en attente de votre réponse`,
		subtitle: "Les questions des sessions de ce projet, la plus ancienne en premier",
		none: "Rien n'attend votre réponse.",
		unnamed: "Nouvelle session",
	},
});
