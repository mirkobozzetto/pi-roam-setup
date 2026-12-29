// The time as the page shows it: how long ago, how long a script runs, and what a line's day is called.

import { useEffect, useState } from "react";

const MINUTE = 60_000;
const UNITS = [
	["minute", 60],
	["hour", 24],
	["day", 30],
	["month", 12],
	["year", Number.POSITIVE_INFINITY],
] as const;

/** The time, drawn again every `ms`. */
export function useNow(ms: number): number {
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), ms);
		return () => clearInterval(timer);
	}, [ms]);
	return now;
}

/** "now", "12 min. ago", "yesterday", in the reader's language. */
export function agoWords(at: number, now: number, locale: string | undefined): string {
	let count = Math.max(0, Math.floor((now - at) / MINUTE));
	const words = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
	for (const [unit, most] of UNITS) {
		if (count < most) return count === 0 ? words.format(0, "second") : words.format(-count, unit);
		count = Math.floor(count / most);
	}
	return "";
}

/** A line's day at its time, noon with none: in this device's time. */
export const timeOf = (day: string, clock = "") => new Date(`${day}T${clock || "12:00"}`).getTime();

/** Days from today to `day`: 0 today, less before it. */
export function daysTo(day: string, now: number): number {
	const today = new Date(now);
	return Math.round(
		(timeOf(day) - new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12).getTime()) / 86_400_000,
	);
}
