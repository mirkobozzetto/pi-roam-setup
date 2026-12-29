// The button's texts.

import { githubAccountPlugin } from "./plugin.ts";

export const messages = githubAccountPlugin.messages({
	en: {
		account: (login: string) => `GitHub account: ${login}`,
		other: (login: string, folders: string) => `GitHub account: ${login}. This folder's is ${folders}`,
		choose: "Choose an account",
		folders: "This folder's account",
	},
	fr: {
		account: (login: string) => `Compte GitHub : ${login}`,
		other: (login: string, folders: string) => `Compte GitHub : ${login}. Celui de ce dossier est ${folders}`,
		choose: "Choisir un compte",
		folders: "Le compte de ce dossier",
	},
});
