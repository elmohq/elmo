import { dateFormatter } from "@/lib/date-formatter";
import { getLocale } from "@/paraglide/runtime";

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
	["day", 86_400_000],
	["hour", 3_600_000],
	["minute", 60_000],
];

/** "3 hours ago" or "in 20 minutes", in the largest whole unit; "now" within a minute. */
export function formatRelative(at: string, style: Intl.RelativeTimeFormatStyle = "long"): string {
	const elapsed = new Date(at).getTime() - Date.now();
	const formatter = new Intl.RelativeTimeFormat(getLocale(), { numeric: "auto", style });
	const match = UNITS.find(([, ms]) => Math.abs(elapsed) >= ms);
	return match ? formatter.format(Math.trunc(elapsed / match[1]), match[0]) : formatter.format(0, "second");
}

export const formatRelativeShort = (at: string) => formatRelative(at, "narrow");

export const formatNumber = (value: number) => value.toLocaleString(getLocale());

export const formatDay = (at: string) =>
	dateFormatter({ year: "numeric", month: "short", day: "numeric" }).format(new Date(at));

export function formatDelayHours(hours: number): string {
	const weeks = Math.floor(hours / (7 * 24));
	const days = Math.floor((hours % (7 * 24)) / 24);
	const remaining = Math.round((hours % 24) * 10) / 10;
	const parts = [weeks && `${weeks}w`, days && `${days}d`, remaining && `${remaining}h`].filter(Boolean);
	return parts.length > 0 ? parts.join(" ") : "0h";
}
