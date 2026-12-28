import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
	getBrandAnalytics,
	getBrandCitationDomains,
	getBrandCitationUrls,
	getBrandPromptPerformance,
	getBrandQueryFanout,
	getBrandShareOfVoice,
	getBrandVisibility,
	getCompetitiveLandscape,
} from "@/server/analytics-core";
import {
	createBrand,
	createCitation,
	createCompetitor,
	createPrompt,
	createRun,
	deleteBrand,
	rebuildRollups,
} from "@/test/integration/stats-fixtures";

const window = { from: "2026-03-01", to: "2026-03-03", timezone: "UTC" };

/** These runs were matched by name, before the judge, so they carry no sentiment or position. */
const UNJUDGED = {
	sentiment: { positive: 0, neutral: 0, negative: 0, mixed: 0, score: null },
	position: { average: null },
};

let brandId: string;
let pricing: string;
let branded: string;
let idle: string;

beforeAll(async () => {
	brandId = await createBrand({ name: "Acme", website: "https://acme.example" });
	await createCompetitor(brandId, "Globex", ["globex.example"]);
	pricing = await createPrompt(brandId, { value: "acme pricing alternatives", tags: ["pricing"] });
	branded = await createPrompt(brandId, { value: "is acme any good", systemTags: ["branded"] });
	idle = await createPrompt(brandId, { value: "never scheduled" });
	const disabled = await createPrompt(brandId, { enabled: false });

	const before = await createRun(brandId, pricing, { at: "2026-02-27T10:00:00Z", brandMentioned: false });
	await createCitation(before, "https://review.example/best");

	const r1 = await createRun(brandId, pricing, {
		at: "2026-03-01T10:00:00Z",
		brandMentioned: true,
		competitors: ["Globex"],
		webQueries: ["acme pricing 2026"],
	});
	await createCitation(r1, "https://acme.example/pricing");
	await createCitation(r1, "https://globex.example/x");
	await createRun(brandId, branded, { at: "2026-03-01T11:00:00Z", brandMentioned: false, competitors: ["Globex"] });
	const r3 = await createRun(brandId, branded, {
		at: "2026-03-02T10:00:00Z",
		brandMentioned: true,
		competitors: ["Globex", "Initech"],
		webQueries: ["acme reviews"],
	});
	await createCitation(r3, "https://review.example/best");
	const r4 = await createRun(brandId, pricing, { at: "2026-03-03T10:00:00Z", brandMentioned: true });
	await createCitation(r4, "https://review.example/best");
	await createCitation(r4, "https://www.acme.example/pricing/");

	const hidden = await createRun(brandId, disabled, { at: "2026-03-02T10:00:00Z", brandMentioned: true });
	await createCitation(hidden, "https://hidden.example/");
	await rebuildRollups(brandId);
});

afterAll(async () => {
	await deleteBrand(brandId);
});

describe("brand visibility", () => {
	it("carries each prompt's latest result forward and reports the last point as current", async () => {
		const visibility = await getBrandVisibility(brandId, window);
		expect(visibility.series).toEqual([
			{ date: "2026-03-01", visibility: 0.5 },
			{ date: "2026-03-02", visibility: 1 },
			{ date: "2026-03-03", visibility: 1 },
		]);
		expect(visibility.currentVisibility).toBe(1);
	});

	it("totals only enabled prompts and the runs that actually happened in the window", async () => {
		expect(await getBrandVisibility(brandId, window)).toMatchObject({
			totalRuns: 4,
			totalPrompts: 3,
			totalCitations: 5,
		});
	});

	it("narrows to prompts matching the tag filter", async () => {
		const visibility = await getBrandVisibility(brandId, window, { tags: "pricing" });
		expect(visibility).toMatchObject({ totalRuns: 2, totalPrompts: 1, currentVisibility: 1 });
		const brandedOnly = await getBrandVisibility(brandId, window, { tags: "branded" });
		expect(brandedOnly.series.map((point) => point.visibility)).toEqual([0, 1, 1]);
	});

	it("narrows to the prompts picked by ID, together with any tag filter", async () => {
		expect(await getBrandVisibility(brandId, window, { prompts: pricing })).toMatchObject({
			totalRuns: 2,
			totalPrompts: 1,
		});
		expect(await getBrandVisibility(brandId, window, { prompts: `${pricing},${branded}` })).toMatchObject({
			totalRuns: 4,
			totalPrompts: 2,
		});
		expect(
			await getBrandVisibility(brandId, window, { prompts: `${pricing},${branded}`, tags: "pricing" }),
		).toMatchObject({ totalRuns: 2, totalPrompts: 1 });
	});

	it("reads an empty prompt filter as every prompt, and an unknown ID as none", async () => {
		expect(await getBrandVisibility(brandId, window, { prompts: "" })).toMatchObject({ totalPrompts: 3 });
		expect(
			await getBrandVisibility(brandId, window, { prompts: "00000000-0000-0000-0000-000000000000" }),
		).toMatchObject({
			totalPrompts: 0,
		});
	});

	it("returns an empty result when no prompt is in scope", async () => {
		expect(await getBrandVisibility(brandId, window, { search: "no prompt says this" })).toEqual({
			currentVisibility: null,
			totalRuns: 0,
			totalPrompts: 0,
			totalCitations: 0,
			series: [],
		});
	});
});

describe("query fan-out", () => {
	const queriesFor = async (prompts?: string) =>
		(await getBrandQueryFanout(brandId, window, { prompts })).topQueries.map((row) => row.query).sort();

	it("lists only the searches behind the prompts picked by ID", async () => {
		expect(await queriesFor()).toEqual(["acme pricing 2026", "acme reviews"]);
		expect(await queriesFor(pricing)).toEqual(["acme pricing 2026"]);
	});
});

describe("share of voice", () => {
	it("ranks the brand against competitors by each prompt's latest mentions", async () => {
		const sov = await getBrandShareOfVoice(brandId, window);
		expect(sov.brandName).toBe("Acme");
		expect(sov.totalRuns).toBe(4);
		expect(sov.brandShare).toBe(0.5);
		expect(sov.entries).toEqual([
			{ name: "Acme", isBrand: true, mentions: 2, prompts: 2, share: 0.5, ...UNJUDGED },
			{ name: "Globex", isBrand: false, mentions: 1, prompts: 1, share: 0.25, ...UNJUDGED },
			{ name: "Initech", isBrand: false, mentions: 1, prompts: 1, share: 0.25, ...UNJUDGED },
		]);
	});

	it("counts only the prompts picked by ID", async () => {
		const sov = await getBrandShareOfVoice(brandId, window, { prompts: branded });
		expect(sov.totalRuns).toBe(2);
		expect(sov.entries.map((entry) => [entry.name, entry.mentions])).toEqual([
			["Acme", 1],
			["Globex", 1],
			["Initech", 1],
		]);
	});

	it("ends its trend on the headline share", async () => {
		const sov = await getBrandShareOfVoice(brandId, window);
		expect(sov.series.map((point) => point.date)).toEqual(["2026-03-01", "2026-03-02", "2026-03-03"]);
		expect(sov.series[0].share).toBeCloseTo(1 / 3);
		expect(sov.series[1].share).toBeCloseTo(2 / 5);
		expect(sov.series.at(-1)?.share).toBe(sov.brandShare);
	});
});

describe("citations", () => {
	const everything = { limit: 100, offset: 0 };

	it("merges URL variants and classifies brand and competitor pages", async () => {
		const { urls, totals } = await getBrandCitationUrls(brandId, window, {}, everything);
		expect(totals).toEqual({ citations: 5, uniqueDomains: 3, uniqueUrls: 3 });
		expect(urls).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					url: "https://acme.example/pricing",
					category: "brand",
					count: 2,
					promptCount: 1,
					isNew: true,
				}),
				expect.objectContaining({ url: "https://globex.example/x", category: "competitor", count: 1, isNew: true }),
				expect.objectContaining({ url: "https://review.example/best", count: 2, promptCount: 2, isNew: false }),
			]),
		);
	});

	it("pages through URLs, with totals over all of them, and searches past the first page", async () => {
		const firstPage = await getBrandCitationUrls(brandId, window, {}, { limit: 1, offset: 0 });
		expect(firstPage.urls).toHaveLength(1);
		expect(firstPage.total).toBe(3);
		expect(firstPage.totals).toEqual({ citations: 5, uniqueDomains: 3, uniqueUrls: 3 });

		const searched = await getBrandCitationUrls(brandId, window, {}, { search: "globex", limit: 1, offset: 0 });
		expect(searched.urls.map((url) => url.url)).toEqual(["https://globex.example/x"]);
		expect(searched.total).toBe(1);
	});

	it("compares each domain with the preceding window of the same length", async () => {
		const { domains } = await getBrandCitationDomains(brandId, window, {}, everything);
		const byDomain = Object.fromEntries(domains.map((domain) => [domain.domain, domain]));
		expect(byDomain["review.example"]).toMatchObject({ count: 2, previousCount: 1, changeFactor: 2, promptCount: 2 });
		expect(byDomain["acme.example"]).toMatchObject({ count: 2, share: 0.4, previousCount: 0, changeFactor: null });
	});
});

describe("prompt performance", () => {
	it("lists every enabled prompt, including ones with no runs in the window", async () => {
		const rows = await getBrandPromptPerformance(brandId, window);
		const byId = Object.fromEntries(rows.map((row) => [row.promptId, row]));
		expect(rows).toHaveLength(3);
		expect(byId[pricing]).toMatchObject({
			tags: ["pricing"],
			totalRuns: 2,
			brandMentionRate: 1,
			competitorMentionRate: 0.5,
			lastRunAt: "2026-03-03T00:00:00.000Z",
			firstEvaluatedAt: "2026-02-27T10:00:00.000Z",
		});
		expect(byId[branded]).toMatchObject({ totalRuns: 2, brandMentionRate: 0.5, competitorMentionRate: 1 });
		expect(byId[idle]).toMatchObject({ totalRuns: 0, lastRunAt: null, firstEvaluatedAt: null });
	});
});

describe("brand analytics", () => {
	it("reports the same totals as the individual sections", async () => {
		const analytics = await getBrandAnalytics(brandId, window);
		expect(analytics.totals).toEqual({ runs: 4, prompts: 3, citations: 5, uniqueDomains: 3, uniqueUrls: 3 });
		expect(analytics.visibility.current).toBe(1);
		expect(analytics.shareOfVoice.brand).toBe(0.5);
		expect(analytics.models).toEqual([
			{ model: "chatgpt", label: "ChatGPT", runs: 4, brandMentions: 3, visibility: 0.75, citations: 5, ...UNJUDGED },
		]);
	});
});

describe("competitive landscape", () => {
	it("gives the brand the same figures as the visibility and share-of-voice pages, day by day", async () => {
		const [landscape, visibility, sov] = await Promise.all([
			getCompetitiveLandscape(brandId, window),
			getBrandVisibility(brandId, window),
			getBrandShareOfVoice(brandId, window),
		]);
		const acme = landscape.companies[0];
		expect(acme.series.visibility).toEqual(visibility.series.map((point) => point.visibility));
		expect(acme.series.share).toEqual(sov.series.map((point) => point.share));
		expect(acme.totals.visibility).toBe(visibility.currentVisibility);
		expect(acme.totals.share).toBe(sov.brandShare);
		expect(acme.byModel.chatgpt?.visibility).toBe(visibility.currentVisibility);
		// Only tracked competitors are listed; a company the answers name but nobody tracks isn't.
		expect(landscape.companies.map((c) => c.name)).toEqual(["Acme", "Globex"]);
	});
});
