import { describe, expect, it } from "vitest";
import { isDue, nextAttemptAt, type TargetAttempt } from "./due";

const HOUR = 60 * 60 * 1000;
const NOW = new Date("2026-08-05T12:00:00Z");
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * HOUR);
const daily = { intervalHours: 24 };

function attempt(overrides: Partial<TargetAttempt> = {}): TargetAttempt {
	return { lastAttemptAt: hoursAgo(1), attemptsSinceSuccess: 0, runRequestedAt: null, ...overrides };
}

describe("when a target is due", () => {
	it("runs one that has never been attempted", () => {
		expect(isDue(daily, undefined, NOW)).toBe(true);
	});

	it("waits out the interval after a success", () => {
		expect(isDue(daily, attempt({ lastAttemptAt: hoursAgo(23.9) }), NOW)).toBe(false);
		expect(isDue(daily, attempt({ lastAttemptAt: hoursAgo(24) }), NOW)).toBe(true);
	});

	it("follows a changed interval at once, in either direction", () => {
		const ran = attempt({ lastAttemptAt: hoursAgo(10) });
		expect(isDue({ intervalHours: 6 }, ran, NOW)).toBe(true);
		expect(isDue({ intervalHours: 48 }, ran, NOW)).toBe(false);
	});

	it("retries a failure sooner than the interval, but not straight away", () => {
		expect(isDue(daily, attempt({ lastAttemptAt: hoursAgo(0.1), attemptsSinceSuccess: 1 }), NOW)).toBe(false);
		expect(isDue(daily, attempt({ lastAttemptAt: hoursAgo(0.25), attemptsSinceSuccess: 1 }), NOW)).toBe(true);
	});

	it("runs one that was asked for, even mid-interval or mid-backoff", () => {
		expect(isDue(daily, attempt({ runRequestedAt: NOW }), NOW)).toBe(true);
		expect(isDue(daily, attempt({ runRequestedAt: NOW, attemptsSinceSuccess: 5 }), NOW)).toBe(true);
	});
});

/** The hours a target is sent to its provider at, checking once a minute the way the scheduler does. */
function simulate(days: number, intervalHours: number, succeeds: (hour: number) => boolean): number[] {
	const attempts: number[] = [];
	let state: TargetAttempt | undefined;
	for (let ms = 0; ms < days * 24 * HOUR; ms += 60_000) {
		const now = new Date(ms);
		if (!isDue({ intervalHours }, state, now)) continue;
		attempts.push(ms / HOUR);
		const attemptsSinceSuccess = succeeds(ms / HOUR) ? 0 : (state?.attemptsSinceSuccess ?? 0) + 1;
		state = { lastAttemptAt: now, attemptsSinceSuccess, runRequestedAt: null };
	}
	return attempts;
}

const perDay = (attempts: number[], days: number) =>
	Array.from({ length: days }, (_, day) => attempts.filter((hour) => Math.floor(hour / 24) === day).length);

// Every attempt is a paid call, so an attempt count is a bill.
describe("what a target costs while its provider is broken", () => {
	it("settles at the ordinary cadence instead of retrying all day", () => {
		const days = perDay(
			simulate(4, 24, () => false),
			4,
		);
		expect(days[0]).toBeLessThanOrEqual(8);
		expect(days.slice(1)).toEqual([1, 1, 1]);
	});

	it("never retries sooner than the shortest backoff", () => {
		const attempts = simulate(3, 24, () => false);
		const gaps = attempts.slice(1).map((hour, i) => hour - attempts[i]);
		expect(Math.min(...gaps)).toBeGreaterThanOrEqual(0.25);
	});

	it("gets no extra attempts on a short cadence", () => {
		expect(perDay(simulate(3, 1, () => false).slice(1), 3).slice(1)).toEqual([24, 24]);
	});

	it("goes back to its cadence after an outage without a catch-up burst", () => {
		const days = perDay(
			simulate(4, 24, (hour) => hour >= 12),
			4,
		);
		expect(days[0]).toBeLessThanOrEqual(8);
		expect(days.slice(1)).toEqual([1, 1, 1]);
	});

	it("runs exactly on cadence while the provider is fine", () => {
		expect(
			perDay(
				simulate(4, 24, () => true),
				4,
			),
		).toEqual([1, 1, 1, 1]);
	});
});

describe("nextAttemptAt", () => {
	it("says when a healthy target runs next", () => {
		expect(nextAttemptAt(daily, attempt())).toEqual(new Date(NOW.getTime() + 23 * HOUR));
	});
});
