import { describe, expect, it } from "vitest";
import { CLEARED_FILTERS, hasActiveFilters } from "@/hooks/use-list-filters";

describe("clearing filters", () => {
	it.each([
		{ q: "shoes" },
		{ tags: "branded" },
		{ countries: "US" },
		{ languages: "en" },
		{ prompts: "p1,p2" },
		{ model: "chatgpt" },
	])("detects and clears %o while keeping the lookback", (filter) => {
		const search = { lookback: "1m", ...filter };
		expect(hasActiveFilters(search)).toBe(true);

		const cleared = { ...search, ...CLEARED_FILTERS };
		expect(hasActiveFilters(cleared)).toBe(false);
		expect(cleared.lookback).toBe("1m");
	});

	it("does not count the lookback or the all-models default as a filter", () => {
		expect(hasActiveFilters({ lookback: "1m", model: "all" })).toBe(false);
	});
});
