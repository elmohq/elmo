import { describe, expect, it } from "vitest";
import {
	costPerAnswerRows,
	directoryCompetitors,
	getAlternatives,
	getAlternativesGuide,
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
		expect(basic?.answers).toMatch(/^up to 24,000 /);
		expect(basic?.cost).toBe("about 0.4 cents");
	});

	it("shows no per-answer table for a tool that publishes no answer counts", () => {
		const profound = getCompetitorBySlug("profound");
		if (!profound) throw new Error("profound missing");
		expect(costPerAnswerRows(profound)).toEqual([]);
	});
});

describe("alternatives guides", () => {
	it("counts Elmo and every listed tool in the LLM Pulse title, with a blurb for each tool", () => {
		const llmPulse = getCompetitorBySlug("llm-pulse");
		if (!llmPulse) throw new Error("llm-pulse missing");
		const guide = getAlternativesGuide(llmPulse);
		if (!guide) throw new Error("llm-pulse guide missing");
		expect(guide.title).toMatch(new RegExp(`^${guide.tools.length + 1} Best LLM Pulse Alternatives`));
		expect(guide.tools.map((tool) => tool.slug).sort()).toEqual(Object.keys(guide.blurbs).sort());
	});

	it("leaves tools without a guide on the generated page", () => {
		const scrunch = getCompetitorBySlug("scrunch");
		if (!scrunch) throw new Error("scrunch missing");
		expect(getAlternativesGuide(scrunch)).toBeUndefined();
	});
});
