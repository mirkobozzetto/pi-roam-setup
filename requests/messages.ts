// The tab's and its page's texts, and what the sessions are told.

import { formatNumber, formatTime } from "@earendil-works/pi-roam/v1";
import { requestsPlugin } from "./plugin.ts";
import type { End } from "./scripts.ts";

const DAY = { weekday: "short", day: "numeric", month: "long" } as const;
const SHORT = { day: "2-digit", month: "2-digit" } as const;
const TIME = { hour: "numeric", minute: "2-digit" } as const;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const two = (count: number) => formatNumber(count, { minimumIntegerDigits: 2 });

export const messages = requestsPlugin.messages({
	en: {
		requests: "Requests",
		waitingForYou: (count: number) => `Requests, ${count} waiting for you`,
		subtitle: "What waits for an answer, for you or for a day, in all your projects",
		questions: "Questions",
		questionsAre: "I need your answer",
		noQuestion: "No question.",
		todo: "To do",
		todoIs: "Only you can do it",
		nothingToDo: "Nothing to do.",
		waiting: "Waiting",
		waitingIs: "We wait for someone or for a day",
		nothingWaits: "Nobody and nothing is waited for.",
		undated: "No date",
		scripts: "Scripts at work",
		scriptsAre: "You can stop them",
		noScript: "No script at work.",
		looked: (ago: string) => `Checked ${ago}`,
		unnamed: "New session",
		answered: (words: string) => `Answered: ${words}`,
		allowed: "Allowed",
		yes: "Yes",
		no: "No",
		refused: "Refused",
		gone: "Closed",
		today: "Today",
		day: (at: number) => formatTime(at, DAY),
		time: (at: number) => `at ${formatTime(at, TIME)}`,
		since: (at: number) => `since ${formatTime(at, SHORT)}`,
		badCheck: "Check failed",
		told: (name: string) => (name === "" ? "Its session is told." : `${name} is told.`),
		done: "Done.",
		stop: "Stop",
		stopScript: (title: string) => `Stop: ${title}`,
		every: (minutes: number) => `Every ${minutes} minutes`,
		once: "One check",
		runs: (elapsed: string, limit: string) => `for ${elapsed}, stops by itself after ${limit}`,
		seconds: (count: number) => `${count} s`,
		minutes: (count: number) => `${count} min`,
		minutesSeconds: (minutes: number, seconds: number) => `${minutes} min ${two(seconds)} s`,
		endedWell: "Ended well.",
		endedBadly: (code: number) => `Ended with error ${code}.`,
		stopped: "Stopped.",
		late: "Stopped at its limit.",
		much: "Stopped: it printed too much.",
		lost: "Lost: the machine stopped it.",
		failed: "This didn't reach Pi's server. Try again.",
		trouble: (why: string) => `The file of what waits can't be read, nothing in it is lost: ${why}`,
		// What a session is told.
		tellDay: (what: string, line: string) =>
			`Its day has come: ${what}\n\nOnce done, take line ${line} out of Requests (settle), or give it another day (change).`,
		tellTicked: (what: string) => `Done by its person, ticked in Requests: ${what}`,
		tellNext: (title: string, next: string, line: string) =>
			`The check is good: ${title}\n\nLeft to do: ${next}\n\nThen take line ${line} out of Requests (settle).`,
		tellBad: (title: string, how: string) => `This check is not good: ${title}\n\n${how}`,
		tellScript: (title: string, how: string, after: string) => `Script: ${title}\n\n${how} After ${after}.`,
		printed: (text: string) => `The end of what it printed:\n\n${text}`,
		whole: (path: string) => `All of it: ${path}`,
	},
	fr: {
		requests: "Requests",
		waitingForYou: (count: number) => `Requests, ${count} en attente de toi`,
		subtitle: "Ce qui attend une réponse, un geste ou une date, dans tous tes projets",
		questions: "Questions",
		questionsAre: "J'ai besoin de ta réponse",
		noQuestion: "Aucune question.",
		todo: "À faire",
		todoIs: "Toi seul peux le faire",
		nothingToDo: "Rien à faire.",
		waiting: "En attente",
		waitingIs: "On attend quelqu'un ou une date",
		nothingWaits: "On n'attend rien ni personne.",
		undated: "Sans date",
		scripts: "Scripts en cours",
		scriptsAre: "Tu peux les arrêter",
		noScript: "Aucun script en cours.",
		looked: (ago: string) => `Vérifié ${ago}`,
		unnamed: "Nouvelle session",
		answered: (words: string) => `Répondu : ${words}`,
		allowed: "Autorisé",
		yes: "Oui",
		no: "Non",
		refused: "Refusé",
		gone: "Fermée",
		today: "Aujourd'hui",
		day: (at: number) => capital(formatTime(at, DAY)),
		// "à 9 h", "à 9 h 30": Intl has the digits of a timetable only.
		time: (at: number) => {
			const date = new Date(at);
			return `à ${date.getHours()} h${date.getMinutes() === 0 ? "" : ` ${two(date.getMinutes())}`}`;
		},
		since: (at: number) => `depuis le ${formatTime(at, SHORT)}`,
		badCheck: "Contrôle raté",
		told: (name: string) => (name === "" ? "Sa session est prévenue." : `${name} est prévenu.`),
		done: "Fait.",
		stop: "Arrêter",
		stopScript: (title: string) => `Arrêter : ${title}`,
		every: (minutes: number) => `Toutes les ${minutes} minutes`,
		once: "Un contrôle",
		runs: (elapsed: string, limit: string) => `depuis ${elapsed} · s'arrête seul après ${limit}`,
		seconds: (count: number) => `${count} s`,
		minutes: (count: number) => `${count} min`,
		minutesSeconds: (minutes: number, seconds: number) => `${minutes} min ${two(seconds)} s`,
		endedWell: "Fini, sans erreur.",
		endedBadly: (code: number) => `Fini avec l'erreur ${code}.`,
		stopped: "Arrêté.",
		late: "Arrêté à sa limite de temps.",
		much: "Arrêté : il écrivait trop.",
		lost: "Perdu : la machine l'a arrêté.",
		failed: "Le serveur de Pi n'a pas reçu ce geste. Réessaie.",
		trouble: (why: string) => `Le fichier des attentes ne se lit pas, rien n'y est perdu : ${why}`,
		tellDay: (what: string, line: string) =>
			`C'est le jour : ${what}\n\nUne fois fait, sors la ligne ${line} de Requests (settle), ou change sa date (change).`,
		tellTicked: (what: string) => `Fait, coché dans Requests : ${what}`,
		tellNext: (title: string, next: string, line: string) =>
			`Le contrôle est bon : ${title}\n\nReste à faire : ${next}\n\nPuis sors la ligne ${line} de Requests (settle).`,
		tellBad: (title: string, how: string) => `Ce contrôle n'est pas bon : ${title}\n\n${how}`,
		tellScript: (title: string, how: string, after: string) => `Script : ${title}\n\n${how} Après ${after}.`,
		printed: (text: string) => `La fin de ce qu'il a écrit :\n\n${text}`,
		whole: (path: string) => `Le tout : ${path}`,
	},
});

type Words = ReturnType<typeof messages.in>;

/** How a script ended (`scripts.ts`), in words. */
export function endWords({ kind, code = 0 }: { readonly kind: End["kind"]; readonly code?: number }, t: Words): string {
	if (kind !== "ended") return t(kind);
	return code === 0 ? t("endedWell") : t("endedBadly", code);
}
