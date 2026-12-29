import { describe, expect, it } from "vitest";
import { hasFanoutDrifted, observeFanout, type ProviderTestEntry } from "./fanout-drift";
import type { FanoutSupport } from "./fanout-support";

const NOW = new Date("2026-06-30T00:00:00Z");

/** `count` runs six hours apart, the newest ending `endDaysAgo` days before NOW. */
function runs(count: number, endDaysAgo: number, entry: Partial<ProviderTestEntry> = {}): ProviderTestEntry[] {
	const end = NOW.getTime() - endDaysAgo * 86_400_000;
	return Array.from({ length: count }, (_, i) => ({
		ts: new Date(end - (count - 1 - i) * 6 * 3_600_000).toISOString(),
		status: "pass",
		realWebQueries: 0,
		...entry,
	}));
}

const drifted = (status: FanoutSupport["status"], history: ProviderTestEntry[]) =>
	hasFanoutDrifted(
		status === "discontinued" ? { status, since: "2026-01-01" } : { status },
		observeFanout(history, NOW),
	);

describe("fan-out drift", () => {
	it("flags a discontinued target that returns queries again", () => {
		expect(drifted("discontinued", [...runs(20, 1), ...runs(1, 0, { realWebQueries: 2 })])).toBe(true);
	});

	it("flags a supported target that went quiet, with the last day it worked", () => {
		const history = [...runs(4, 10, { realWebQueries: 3 }), ...runs(36, 0)];
		expect(drifted("supported", history)).toBe(true);
		expect(observeFanout(history, NOW)).toEqual({ status: "silent", lastSeen: "2026-06-20T00:00:00.000Z" });
	});

	it("allows a supported target an occasional run without queries", () => {
		expect(drifted("supported", [...runs(1, 2, { realWebQueries: 3 }), ...runs(4, 0)])).toBe(false);
	});

	it("accepts silence from a target that never returned queries or stopped", () => {
		expect(drifted("never", runs(20, 0))).toBe(false);
		expect(drifted("discontinued", runs(20, 0))).toBe(false);
	});

	it("flags a target listed as never returning queries when its history has some", () => {
		expect(drifted("never", [...runs(4, 10, { realWebQueries: 3 }), ...runs(36, 0)])).toBe(true);
	});

	it("flags a discontinued target that returned queries after its listed date", () => {
		const observed = observeFanout([...runs(4, 10, { realWebQueries: 3 }), ...runs(36, 0)], NOW);
		expect(hasFanoutDrifted({ status: "discontinued", since: "2026-06-19" }, observed)).toBe(true);
		expect(hasFanoutDrifted({ status: "discontinued", since: "2026-06-20" }, observed)).toBe(false);
	});

	it("does not mistake failing tests for a target that stopped returning queries", () => {
		const history = [...runs(4, 10, { realWebQueries: 3 }), ...runs(36, 0, { status: "fail" })];
		expect(drifted("supported", history)).toBe(false);
	});

	it("draws no conclusion from a short history", () => {
		expect(drifted("supported", runs(3, 0))).toBe(false);
		expect(drifted("supported", [])).toBe(false);
	});

	it("flags an undeclared target once its behavior is known", () => {
		expect(drifted("unknown", runs(20, 0))).toBe(true);
		expect(drifted("unknown", runs(20, 0, { realWebQueries: 1 }))).toBe(true);
	});
});
