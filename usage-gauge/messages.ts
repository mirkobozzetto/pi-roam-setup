// The gauge's texts.

import { formatNumber, formatTime } from "@earendil-works/pi-roam/v1";
import { usageGaugePlugin } from "./plugin.ts";

const PERCENT = { style: "percent" } as const;
const CLOCK = { hour: "numeric", minute: "2-digit" } as const;
const DAY = { weekday: "short", hour: "numeric", minute: "2-digit" } as const;

const percent = (used: number) => formatNumber(used / 100, PERCENT);

export const messages = usageGaugePlugin.messages({
	en: {
		title: "Claude accounts",
		inUse: "in use",
		session: "5 hours",
		week: "Week",
		sessionShort: "5h",
		weekShort: "7d",
		percent,
		name: (limit: string, used: number) => `Claude plan, ${limit}: ${percent(used)} used`,
		resetsToday: (at: number) => `Starts again at ${formatTime(at, CLOCK)}`,
		resetsLater: (at: number) => `Starts again ${formatTime(at, DAY)}`,
		idle: "Not started",
	},
	fr: {
		title: "Comptes Claude",
		inUse: "en cours",
		session: "5 heures",
		week: "Semaine",
		sessionShort: "5 h",
		weekShort: "7 j",
		percent,
		name: (limit: string, used: number) => `Abonnement Claude, ${limit} : ${percent(used)} utilisés`,
		resetsToday: (at: number) => `Remise à zéro à ${formatTime(at, CLOCK)}`,
		resetsLater: (at: number) => `Remise à zéro ${formatTime(at, DAY)}`,
		idle: "Pas commencée",
	},
});
