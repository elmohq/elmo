import { categorizeDomain } from "@workspace/lib/citations/domain-lists";
import { describe, expect, it } from "vitest";
import { buildCompetitorOnlyPrompts } from "@/lib/citation-gaps";

const brandDomains = new Set(["acme.example"]);
const competitorDomains = new Set(["rival.example", "docs.rival.example", "other.example"]);
const competitorsList = [
	{ id: "comp-1", domains: ["https://rival.example", "docs.rival.example"] },
	{ id: "comp-2", domains: ["other.example"] },
];

const promptTexts: Record<string, string> = {
	"p-1": "best widgets for teams",
	"p-2": "acme vs rival",
	"p-3": "widget pricing comparison",
	"p-4": "how to install widgets",
};

const categorize = (domain: string) => categorizeDomain(domain, brandDomains, competitorDomains);
const promptValue = (id: string) => promptTexts[id];

describe("buildCompetitorOnlyPrompts", () => {
	it("returns prompts with competitor citations and no brand citations, sorted by count descending", () => {
		const result = buildCompetitorOnlyPrompts({
			pages: [
				// p-1: 1 competitor, 2 citations, no brand
				{ prompt_id: "p-1", domain: "rival.example", count: 2 },
				{ prompt_id: "p-1", domain: "blog.example", count: 5 },
				// p-2: has both brand and competitor -> excluded
				{ prompt_id: "p-2", domain: "acme.example", count: 1 },
				{ prompt_id: "p-2", domain: "rival.example", count: 4 },
				// p-3: 2 competitors (one via subdomain), 5 citations total, no brand
				{ prompt_id: "p-3", domain: "rival.example", count: 1 },
				{ prompt_id: "p-3", domain: "docs.rival.example", count: 2 },
				{ prompt_id: "p-3", domain: "sub.other.example", count: 2 },
				// p-4: only non-competitor domain -> excluded
				{ prompt_id: "p-4", domain: "wikipedia.org", count: 3 },
			],
			competitorsList,
			promptValue,
			categorizeDomain: categorize,
		});

		expect(result).toEqual([
			{
				id: "p-3",
				value: "widget pricing comparison",
				competitorCitationCount: 5,
				uniqueCompetitors: 2,
			},
			{
				id: "p-1",
				value: "best widgets for teams",
				competitorCitationCount: 2,
				uniqueCompetitors: 1,
			},
		]);
	});

	it("skips prompts whose promptValue is undefined", () => {
		const result = buildCompetitorOnlyPrompts({
			pages: [{ prompt_id: "p-missing", domain: "rival.example", count: 3 }],
			competitorsList,
			promptValue,
			categorizeDomain: categorize,
		});

		expect(result).toEqual([]);
	});
});
