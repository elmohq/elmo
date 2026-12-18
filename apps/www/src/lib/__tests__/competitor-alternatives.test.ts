import { describe, expect, it } from "vitest";
import {
	directoryCompetitors,
	getAlternatives,
	getCompetitorBySlug,
	hasComparisonPage,
	indexableCategories,
	toolsInCategory,
} from "@/lib/competitors";

describe("getAlternatives", () => {
	it("lists RankSpot last among the Sight AI alternatives", () => {
		const sightAi = getCompetitorBySlug("sight-ai");
		if (!sightAi) throw new Error("sight-ai missing");
		const alternatives = getAlternatives(sightAi);
		expect(alternatives).toHaveLength(6);
		expect(alternatives.at(-1)?.slug).toBe("rankspot");
	});

	it("never lists a tool as its own alternative", () => {
		const rankSpot = getCompetitorBySlug("rankspot");
		if (!rankSpot) throw new Error("rankspot missing");
		expect(getAlternatives(rankSpot).map((c) => c.slug)).not.toContain("rankspot");
	});
});

describe("directory links", () => {
	it("only lists tools whose comparison page exists", () => {
		const listed = [...directoryCompetitors, ...indexableCategories.flatMap((category) => toolsInCategory(category))];
		expect(listed.filter((c) => !hasComparisonPage(c)).map((c) => c.slug)).toEqual([]);
	});
});
