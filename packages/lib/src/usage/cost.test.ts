import { afterEach, describe, expect, it, vi } from "vitest";
import { estimateRunCostUsd, failedRunCostUsd, projectMonthlyTargetCostUsd, runCostUsd } from "./cost";

describe("estimateRunCostUsd", () => {
	it("prices a run by provider", () => {
		expect(estimateRunCostUsd("brightdata", false)).toBe(0.01);
		expect(estimateRunCostUsd("dataforseo", false)).toBe(0.005);
	});

	it.each(["anthropic-api", "zai-api"])("adds %s's per-use web search charge only when grounded", (provider) => {
		const base = estimateRunCostUsd(provider, false);
		const grounded = estimateRunCostUsd(provider, true);
		expect(base).not.toBeNull();
		expect(grounded).toBeGreaterThan(base as number);
	});

	it("adds Gemini's per-query grounding charge only when grounded", () => {
		const base = estimateRunCostUsd("gemini-api", false);
		const grounded = estimateRunCostUsd("gemini-api", true);
		expect(base).not.toBeNull();
		expect(grounded).toBeGreaterThan(base as number);
	});

	it("reports nothing for an unpriced or missing provider", () => {
		expect(estimateRunCostUsd("some-new-provider", false)).toBeNull();
		expect(estimateRunCostUsd(null, false)).toBeNull();
	});
});

describe("projectMonthlyTargetCostUsd", () => {
	it("multiplies per-run cost by prompts, cadence, replication and 30 days", () => {
		// 10 prompts x 4/day x 5 calls x 30 days = 6000 runs at a cent each.
		expect(
			projectMonthlyTargetCostUsd({ costPerRunUsd: 0.01, enabledPrompts: 10, runsPerDay: 4, replication: 5 }),
		).toBeCloseTo(60, 6);
	});

	it("costs nothing when a brand has no enabled prompts", () => {
		expect(projectMonthlyTargetCostUsd({ costPerRunUsd: 0.01, enabledPrompts: 0, runsPerDay: 4, replication: 5 })).toBe(
			0,
		);
	});

	it("stays unknown when the per-run cost is unknown, rather than guessing zero", () => {
		expect(
			projectMonthlyTargetCostUsd({ costPerRunUsd: null, enabledPrompts: 10, runsPerDay: 4, replication: 5 }),
		).toBeNull();
	});
});

describe("runCostUsd", () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it("uses the dollars the provider billed over any estimate", () => {
		expect(runCostUsd({ provider: "openrouter", webSearchEnabled: false, billedUsd: 0.0006 })).toBe(0.0006);
	});

	it("converts billed credits to dollars at the configured rate", () => {
		vi.stubEnv("CLORO_USD_PER_CREDIT", "0.002");
		expect(runCostUsd({ provider: "cloro", webSearchEnabled: true, billedCredits: 7 })).toBeCloseTo(0.014, 9);
	});

	it("falls back to the flat estimate for billed credits when no rate is configured", () => {
		vi.stubEnv("CLORO_USD_PER_CREDIT", "");
		expect(runCostUsd({ provider: "cloro", webSearchEnabled: true, billedCredits: 7 })).toBe(
			estimateRunCostUsd("cloro", true),
		);
	});

	it("falls back to the flat estimate when the provider reported nothing", () => {
		expect(runCostUsd({ provider: "brightdata", webSearchEnabled: true })).toBe(estimateRunCostUsd("brightdata", true));
	});
});

describe("failedRunCostUsd", () => {
	it("costs nothing for providers that only bill results", () => {
		expect(failedRunCostUsd("cloro", true)).toBe(0);
		expect(failedRunCostUsd("openrouter", false)).toBe(0);
	});

	it("keeps the estimate for providers that may bill a failed call", () => {
		expect(failedRunCostUsd("brightdata", true)).toBe(estimateRunCostUsd("brightdata", true));
	});
});
