import { describe, expect, it } from "vitest";
import {
	costPerAnswerRows,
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

describe("cost per answer", () => {
	it("prices Peec AI Starter at about 2.1 cents an answer", () => {
		const peec = getCompetitorBySlug("peec-ai");
		if (!peec) throw new Error("peec-ai missing");
		expect(costPerAnswerRows(peec).find((row) => row.plan === "Peec AI Starter")?.cost).toBe("about 2.1 cents");
	});

	it("counts Elmo Basic as prompts × engines × runs a day over 30 days", () => {
		const peec = getCompetitorBySlug("peec-ai");
		if (!peec) throw new Error("peec-ai missing");
		const basic = costPerAnswerRows(peec).find((row) => row.plan === "Elmo Basic");
		expect(basic?.answers).toMatch(/^Up to 24,000 /);
		expect(basic?.cost).toBe("about 0.41 cents");
	});

	it("shows no per-answer table for a tool that publishes no answer counts", () => {
		const profound = getCompetitorBySlug("profound");
		if (!profound) throw new Error("profound missing");
		expect(costPerAnswerRows(profound)).toEqual([]);
	});
});
