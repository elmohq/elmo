import { describe, expect, it } from "vitest";
import { estimateRunCostUsd, projectMonthlyTargetCostUsd } from "./cost";

describe("estimateRunCostUsd", () => {
	it("prices a run by provider", () => {
		expect(estimateRunCostUsd({ provider: "brightdata", webSearch: false })).toBe(0.01);
		expect(estimateRunCostUsd({ provider: "dataforseo", webSearch: false })).toBe(0.005);
	});

	it("adds Anthropic's per-use web search charge only when grounded", () => {
		const base = estimateRunCostUsd({ provider: "anthropic-api", webSearch: false });
		const grounded = estimateRunCostUsd({ provider: "anthropic-api", webSearch: true });
		expect(base).not.toBeNull();
		expect(grounded).toBeGreaterThan(base as number);
	});

	it("adds the same charge for grounded Claude on OpenRouter, and only for Claude", () => {
		const claude = { provider: "openrouter", version: "anthropic/claude-sonnet-5.5:online" };
		const base = estimateRunCostUsd({ ...claude, webSearch: false });
		expect(estimateRunCostUsd({ ...claude, webSearch: true })).toBeGreaterThan(base as number);
		const other = { provider: "openrouter", version: "x-ai/grok-4.7:online", webSearch: true };
		expect(estimateRunCostUsd(other)).toBe(base);
	});

	it("reports nothing for an unpriced or missing provider", () => {
		expect(estimateRunCostUsd({ provider: "some-new-provider", webSearch: false })).toBeNull();
		expect(estimateRunCostUsd({ provider: null, webSearch: false })).toBeNull();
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
