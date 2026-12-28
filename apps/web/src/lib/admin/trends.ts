import { type LookbackPeriod, type LookbackPreset, parseCustomLookback } from "@/lib/lookback";

const DAY_MS = 86_400_000;
const PRESET_DAYS: Record<Exclude<LookbackPreset, "all">, number> = {
	"1w": 7,
	"1m": 30,
	"3m": 90,
	"6m": 180,
	"1y": 365,
};

export interface DayWindow {
	from: string;
	to: string;
}

const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Inclusive UTC days. Open-ended lookbacks start at `earliest`, the instance's first day. */
export function adminDayWindow(lookback: LookbackPeriod, now: Date, earliest: string | null): DayWindow {
	const today = isoDay(now.getTime());
	const custom = parseCustomLookback(lookback);
	const to = custom?.to && custom.to < today ? custom.to : today;
	const first = earliest ?? today;
	const from = custom
		? (custom.from ?? first)
		: lookback === "all"
			? first
			: isoDay(now.getTime() - (PRESET_DAYS[lookback as keyof typeof PRESET_DAYS] - 1) * DAY_MS);
	return { from: from > to ? to : from, to };
}

const MAX_DAILY_POINTS = 120;

export function trendStepDays(days: number): number {
	return days <= MAX_DAILY_POINTS ? 1 : days <= MAX_DAILY_POINTS * 7 ? 7 : 28;
}

/**
 * Steps end on the last day, so the newest is a full one and only the oldest can
 * be short. Each keeps its last day's date and values, with `summed` keys totaled.
 */
export function condenseDays<T extends { date: string }>(rows: T[], step: number, summed: (keyof T)[] = []): T[] {
	if (step <= 1) return rows;
	const condensed: T[] = [];
	for (let end = rows.length; end > 0; end -= step) {
		const chunk = rows.slice(Math.max(0, end - step), end);
		const totals = Object.fromEntries(
			summed.map((key) => [key, chunk.reduce((sum, row) => sum + Number(row[key]), 0)]),
		);
		condensed.unshift({ ...chunk[chunk.length - 1], ...totals });
	}
	return condensed;
}
