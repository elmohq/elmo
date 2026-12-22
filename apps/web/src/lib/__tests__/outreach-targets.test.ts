import { describe, expect, it } from "vitest";
import type { ChannelRows } from "@/lib/citation-channels";
import { DEFAULT_MINIMUM_CITATIONS, findOutreachTargets } from "@/lib/outreach-targets";

interface Answer {
	mentions: string[];
	cites: string[];
	/** Page category per cited domain, where it isn't "other". */
	categories?: Record<string, string>;
}

/** Tallies answers the way the citation rollups do: per domain and page category. */
function rowsFrom(answers: Answer[]): ChannelRows {
	const domains = new Map<string, ChannelRows["domains"][number]>();
	const competitors = new Map<string, ChannelRows["competitors"][number]>();
	for (const { mentions, cites, categories } of answers) {
		for (const domain of cites) {
			const static_category = (categories?.[domain] ?? "other") as ChannelRows["domains"][number]["static_category"];
			const key = `${domain} ${static_category}`;
			const row = domains.get(key) ?? { domain, static_category, count: 0, brand_count: 0 };
			row.count += 1;
			if (mentions.includes("Acme")) row.brand_count += 1;
			domains.set(key, row);
			for (const competitor_name of mentions.filter((name) => name !== "Acme")) {
				const mention = competitors.get(`${key} ${competitor_name}`) ?? {
					domain,
					static_category,
					competitor_name,
					count: 0,
				};
				mention.count += 1;
				competitors.set(`${key} ${competitor_name}`, mention);
			}
		}
	}
	return { domains: [...domains.values()], competitors: [...competitors.values()] };
}

const find = (answers: Answer[], minCitations = DEFAULT_MINIMUM_CITATIONS) =>
	findOutreachTargets({
		rows: rowsFrom(answers),
		brandDomains: new Set(["acme.example"]),
		competitorDomains: new Set(["rival.example", "other.example"]),
		competitorNames: ["Rival", "Other"],
		minCitations,
	});

const ANSWERS: Answer[] = [
	{ mentions: ["Acme", "Rival"], cites: ["g2.com", "blog.example"] },
	{ mentions: ["Rival"], cites: ["crmweekly.example", "rival.example"] },
	{ mentions: ["Rival"], cites: ["crmweekly.example", "g2.com"] },
	{ mentions: ["Rival", "Other"], cites: ["salesstack.example"] },
	{ mentions: [], cites: ["wiki.example", "wiki.example"] },
];

describe("outreach targets", () => {
	it("lists only sites whose answers mention a competitor and never the brand", () => {
		expect(find(ANSWERS)).toEqual({
			targets: [{ domain: "crmweekly.example", citations: 2, competitors: ["Rival"] }],
			belowMinimum: 1,
			competitorOwned: { domains: 1, citations: 1 },
		});
	});

	it("widens to sites cited once when the minimum is lowered", () => {
		const { targets, belowMinimum } = find(ANSWERS, 1);
		expect(targets).toEqual([
			{ domain: "crmweekly.example", citations: 2, competitors: ["Rival"] },
			{ domain: "salesstack.example", citations: 1, competitors: ["Other", "Rival"] },
		]);
		expect(belowMinimum).toBe(0);
	});

	it("holds a site to the minimum by its citations, not by how many competitors each answer mentions", () => {
		expect(find([{ mentions: ["Rival", "Other"], cites: ["salesstack.example"] }])).toMatchObject({
			targets: [],
			belowMinimum: 1,
		});
	});

	it("counts a site's citations from answers that mention nobody, so totals match Top Cited Domains", () => {
		const { targets } = find([
			{ mentions: ["Rival"], cites: ["crmweekly.example"] },
			{ mentions: [], cites: ["crmweekly.example", "crmweekly.example"] },
		]);
		expect(targets).toEqual([{ domain: "crmweekly.example", citations: 3, competitors: ["Rival"] }]);
	});

	it("rules a site out when the brand is mentioned beside only one kind of its pages", () => {
		const { targets, belowMinimum } = find([
			{ mentions: ["Rival"], cites: ["news.example"] },
			{ mentions: ["Rival"], cites: ["news.example"] },
			{ mentions: ["Acme"], cites: ["news.example"], categories: { "news.example": "pr" } },
		]);
		expect(targets).toEqual([]);
		expect(belowMinimum).toBe(0);
	});

	it("never lists the brand's own sites, and counts competitors' subdomains as theirs", () => {
		const answer = { mentions: ["Rival"], cites: ["docs.acme.example", "blog.rival.example", "notrival.example"] };
		expect(find([answer, answer])).toEqual({
			targets: [{ domain: "notrival.example", citations: 2, competitors: ["Rival"] }],
			belowMinimum: 0,
			competitorOwned: { domains: 1, citations: 2 },
		});
	});

	it("ignores competitors that are no longer tracked", () => {
		const answer = { mentions: ["Removed Co"], cites: ["crmweekly.example"] };
		expect(find([answer, answer]).targets).toEqual([]);
	});

	it("ranks sites by citations and names the most mentioned competitor first", () => {
		const { targets } = find([
			{ mentions: ["Other"], cites: ["a.example", "b.example"] },
			{ mentions: ["Rival"], cites: ["a.example", "b.example"] },
			{ mentions: ["Rival"], cites: ["b.example"] },
		]);
		expect(targets).toEqual([
			{ domain: "b.example", citations: 3, competitors: ["Rival", "Other"] },
			{ domain: "a.example", citations: 2, competitors: ["Other", "Rival"] },
		]);
	});
});
