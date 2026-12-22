import { describe, expect, it } from "vitest";
import {
	computeFanoutAnalysis,
	type FanoutBreakdownRow,
	type FanoutModelTotalRow,
	normTok,
	promptKeywords,
	UNAVAILABLE_SENTINEL,
} from "@/lib/fanout-analysis";

const promptMap = new Map<string, string>([
	["p1", "crm software for startups"],
	["p2", "project management tool"],
]);

describe("promptKeywords", () => {
	it("keeps non-stop-word tokens, dropping stop words and punctuation", () => {
		const kw = promptKeywords("How do Acme widgets compare to other brands?");
		expect(kw.has("acme")).toBe(true);
		expect(kw.has("widgets")).toBe(true);
		expect(kw.has("brands")).toBe(true); // "?" stripped by normalization
		expect(kw.has("how")).toBe(false); // stop word
		expect(kw.has("to")).toBe(false); // stop word
	});

	it("matches a possessive prompt word against the bare form engines search for", () => {
		// Prompt: "How do Acme's formulas adapt to different skin types?"
		// Engines search "acme formula review" — "acme" must bold even though the
		// prompt only contains the possessive "Acme's".
		const kw = promptKeywords("How do Acme's formulas adapt to different skin types?");
		expect(kw.has("acme")).toBe(true); // bare form, from stripping 's
		expect(kw.has("acmes")).toBe(true); // raw normalized form still matches too
		// query-side words are normalized with normTok before lookup
		expect(kw.has(normTok("acme"))).toBe(true);
	});

	it("handles curly-apostrophe possessives and uppercase", () => {
		const kw = promptKeywords("What makes Vendor’s pricing competitive?");
		expect(kw.has("vendor")).toBe(true);
		expect(kw.has("pricing")).toBe(true);
	});
});

describe("words outside English", () => {
	const analyze = (prompt: string, query: string) => {
		const { terms, wordChanges } = computeFanoutAnalysis(
			[{ prompt_id: "p", model: "chatgpt", query, count: 10, brand_mentions: 0 }],
			[{ model: "chatgpt", runs: 10, fanout_runs: 10, total_queries: 10 }],
			new Map([["p", prompt]]),
		);
		const words = (list: { word: string }[]) => list.map((entry) => entry.word).sort();
		return {
			terms: terms.map((entry) => entry.term).sort(),
			added: words(wordChanges.added),
			dropped: words(wordChanges.dropped),
			preserved: words(wordChanges.preserved),
		};
	};

	it("keeps German words with umlauts and eszett whole", () => {
		expect(
			analyze(
				"beste Buchhaltungssoftware für Selbstständige",
				"beste Buchhaltungssoftware Selbstständige 2026 große Auswahl",
			),
		).toEqual({
			terms: ["2026", "auswahl", "beste", "buchhaltungssoftware", "große", "selbstständige"],
			added: ["2026", "auswahl", "große"],
			dropped: ["für"],
			preserved: ["beste", "buchhaltungssoftware", "selbstständige"],
		});
	});

	it("matches a Portuguese word however its accents are encoded", () => {
		const query = "melhor software gestão financeira preços";
		for (const encoded of [query, query.normalize("NFD")]) {
			expect(analyze("melhor software de gestão financeira", encoded)).toEqual({
				terms: ["financeira", "gestão", "melhor", "preços", "software"],
				added: ["preços"],
				dropped: ["de"],
				preserved: ["financeira", "gestão", "melhor", "software"],
			});
		}
	});

	it("counts Russian words, treating an inflected form as a different word", () => {
		expect(analyze("лучшая CRM для малого бизнеса", "лучшая CRM малый бизнес 2026")).toEqual({
			terms: ["2026", "crm", "бизнес", "лучшая", "малый"],
			added: ["2026", "бизнес", "малый"],
			dropped: ["бизнеса", "для", "малого"],
			preserved: ["crm", "лучшая"],
		});
	});

	it("keeps an unspaced run of Japanese as one term", () => {
		expect(analyze("中小企業向け会計ソフト おすすめ", "会計ソフト おすすめ 2026")).toEqual({
			terms: ["2026", "おすすめ", "会計ソフト"],
			added: ["2026", "会計ソフト"],
			dropped: ["中小企業向け会計ソフト"],
			preserved: ["おすすめ"],
		});
	});

	it("keeps the vowel signs inside Hindi words", () => {
		expect(analyze("सबसे अच्छा सॉफ्टवेयर", "अच्छा सॉफ्टवेयर").preserved).toEqual(["अच्छा", "सॉफ्टवेयर"].sort());
	});

	it("matches a capital Turkish İ against the lowercase i engines search with", () => {
		expect(analyze("İstanbul CRM", "istanbul crm").preserved).toEqual(["crm", "istanbul"]);
	});

	it("bolds accented prompt words in the queries that keep them", () => {
		const keywords = promptKeywords("melhor software de gestão?");
		expect(keywords.has(normTok("Gestão,"))).toBe(true);
		expect(keywords.has(normTok("gestão".normalize("NFD")))).toBe(true);
		expect(keywords.has(normTok("gest"))).toBe(false);
		expect(promptKeywords("лучшая CRM").has(normTok("лучшая"))).toBe(true);
	});

	it("still splits English on punctuation and ignores emoji", () => {
		expect(
			analyze("What's the best e-mail CRM for Acme's team in 2026?", "acme e-mail crm❤️ vs g2.com ⭐️ top 10 1️⃣"),
		).toEqual({
			terms: ["10", "acme", "com", "crm", "g2", "mail", "top", "vs"],
			added: ["10", "com", "g2", "top", "vs"],
			dropped: ["2026", "best", "for", "in", "team", "the", "what"],
			preserved: ["acme", "crm", "mail"],
		});
		expect(normTok("e-mail,")).toBe("email");
		expect(normTok("crm❤️")).toBe("crm");
		expect(normTok("⭐️")).toBe("");
	});
});

describe("computeFanoutAnalysis", () => {
	const breakdown: FanoutBreakdownRow[] = [
		{ prompt_id: "p1", model: "chatgpt", query: "best crm software 2026", count: 4, brand_mentions: 3 },
		{ prompt_id: "p1", model: "chatgpt", query: "crm reviews", count: 2, brand_mentions: 0 },
		{ prompt_id: "p1", model: "perplexity", query: "best crm software 2026", count: 1, brand_mentions: 1 },
		{ prompt_id: "p2", model: "chatgpt", query: "top project management tool 2026", count: 3, brand_mentions: 0 },
	];
	const modelTotals: FanoutModelTotalRow[] = [
		{ model: "chatgpt", runs: 10, fanout_runs: 9, total_queries: 9 },
		{ model: "perplexity", runs: 4, fanout_runs: 1, total_queries: 1 },
		{ model: "google-ai-mode", runs: 5, fanout_runs: 0, total_queries: 0 },
	];

	const a = computeFanoutAnalysis(breakdown, modelTotals, promptMap);

	it("computes top queries with brand-mention rate", () => {
		const top = a.topQueries[0];
		expect(top.query).toBe("best crm software 2026");
		expect(top.count).toBe(5);
		expect(top.brandMentionPct).toBe(80); // 4 of 5
	});

	it("computes overall totals and coverage", () => {
		expect(a.totalQueries).toBe(10);
		expect(a.uniqueQueries).toBe(3);
		expect(a.coverageRate).toBe(0.4); // 4 brand mentions / 10 instances
		expect(a.totalRuns).toBe(19);
		expect(a.fanoutRuns).toBe(10);
		expect(a.avgQueriesPerFanoutRun).toBe(1); // 10 / 10
	});

	it("classifies words engines add, drop, and preserve vs the prompt", () => {
		const added = Object.fromEntries(a.wordChanges.added.map((w) => [w.word, w.count]));
		expect(added.best).toBe(5);
		expect(added["2026"]).toBe(8); // both 2026 queries (5 + 3)
		expect(added.top).toBe(3);
		// prompt words aren't "added"
		expect(added.crm).toBeUndefined();
		expect(added.software).toBeUndefined();

		// "crm" is in p1's prompt and kept in all three p1 queries (4 + 2 + 1)
		const preserved = Object.fromEntries(a.wordChanges.preserved.map((w) => [w.word, w.count]));
		expect(preserved.crm).toBe(7);

		// p1 prompt is "crm software for startups"; "startups" is dropped from all three p1 queries
		const dropped = Object.fromEntries(a.wordChanges.dropped.map((w) => [w.word, w.count]));
		expect(dropped.startups).toBe(7);
	});

	it("breaks fan-out down per model, surfacing models that ran without fan-out as zero", () => {
		const byModel = Object.fromEntries(a.byModel.map((m) => [m.model, m]));
		expect(byModel.chatgpt.totalQueries).toBe(9);
		expect(byModel.chatgpt.avgQueriesPerFanoutRun).toBe(1);
		// google-ai-mode ran (runs > 0) but produced no fan-out — listed with zeros.
		expect(byModel["google-ai-mode"]).toMatchObject({ totalQueries: 0, fanoutRuns: 0, avgQueriesPerFanoutRun: 0 });
	});

	it("ranks queries by how many distinct prompts they reach", () => {
		// "best crm software 2026" appears for p1 only (two models, still 1 prompt);
		// the breadth metric counts prompts, not rows or runs.
		const top = a.topByPrompts.find((q) => q.query === "best crm software 2026")!;
		expect(top.prompts).toBe(1);
		expect(top.runs).toBe(5);
		// Highest runs wins the tie-break when prompt counts are equal.
		expect(a.topByPrompts[0].query).toBe("best crm software 2026");
	});

	it("counts a query spanning multiple prompts once per prompt, with per-prompt drill-down refs", () => {
		const spanning: FanoutBreakdownRow[] = [
			{ prompt_id: "p1", model: "chatgpt", query: "crm comparison", count: 1, brand_mentions: 0 },
			{ prompt_id: "p2", model: "chatgpt", query: "crm comparison", count: 3, brand_mentions: 1 },
			{ prompt_id: "p1", model: "perplexity", query: "crm comparison", count: 2, brand_mentions: 0 },
		];
		const b = computeFanoutAnalysis(spanning, modelTotals, promptMap);
		const top = b.topByPrompts[0];
		expect(top).toMatchObject({ query: "crm comparison", prompts: 2, runs: 6 });
		// Drill-down lists the prompts behind the query with per-prompt run counts
		// summed across models (p1: 1 + 2); equal runs tie-break alphabetically.
		expect(top.promptRefs).toEqual([
			{ promptId: "p1", promptValue: "crm software for startups", runs: 3 },
			{ promptId: "p2", promptValue: "project management tool", runs: 3 },
		]);
	});

	it("ranks topByRuns by run instances regardless of prompt spread", () => {
		// "2026" query: 5 runs / 1 prompt; project query: 3 runs / 1 prompt;
		// reviews: 2 runs. Runs ordering differs from the prompts list's tie-breaks.
		expect(a.topByRuns.map((q) => q.runs)).toEqual([5, 3, 2]);
		expect(a.topByRuns[0].query).toBe("best crm software 2026");
	});

	it("rolls up per-prompt fan-out volume and avg queries per fan-out run", () => {
		const promptFanoutRuns = new Map([["p1", 5]]);
		const withRuns = computeFanoutAnalysis(breakdown, modelTotals, promptMap, { promptFanoutRuns });
		const p1 = withRuns.byPrompt.find((p) => p.promptId === "p1")!;
		expect(p1.totalQueries).toBe(7);
		expect(p1.uniqueQueries).toBe(2);
		expect(p1.fanoutRuns).toBe(5);
		expect(p1.avgQueriesPerFanoutRun).toBe(1.4); // 7 / 5
	});

	it("honors limit overrides (single-prompt mode returns full lists)", () => {
		// Default perModelTop is 8 and variations 25; cap them at 1 and verify the
		// override path actually slices, so raising them in single-prompt mode works.
		const capped = computeFanoutAnalysis(breakdown, modelTotals, promptMap, {
			limits: { perModelTop: 1, variations: 1, topQueries: 1 },
		});
		expect(capped.topQueries).toHaveLength(1);
		expect(capped.byModel.find((m) => m.model === "chatgpt")!.topQueries).toHaveLength(1);
		expect(capped.byPrompt.find((p) => p.promptId === "p1")!.variations).toHaveLength(1);
		// uniqueQueries still reports the full distinct count, not the capped list size.
		expect(capped.uniqueQueries).toBe(3);
	});
});

describe("computeFanoutAnalysis: 'unavailable' sentinel", () => {
	// Some providers (OpenRouter always; BrightData/Olostep on extraction failure)
	// store ["unavailable"] in web_queries when a search happened but the strings
	// aren't exposed. It's not a real fan-out query and must never reach the page.
	const breakdown: FanoutBreakdownRow[] = [
		{ prompt_id: "p1", model: "openrouter-claude", query: UNAVAILABLE_SENTINEL, count: 6, brand_mentions: 2 },
		{ prompt_id: "p1", model: "openrouter-gpt", query: "Unavailable", count: 3, brand_mentions: 1 }, // mixed case
		{ prompt_id: "p1", model: "chatgpt", query: "best crm software 2026", count: 4, brand_mentions: 3 },
	];
	// The SQL filters the sentinel, so OpenRouter's model totals come back at 0.
	const modelTotals: FanoutModelTotalRow[] = [
		{ model: "openrouter-claude", runs: 8, fanout_runs: 0, total_queries: 0 },
		{ model: "openrouter-gpt", runs: 5, fanout_runs: 0, total_queries: 0 },
		{ model: "chatgpt", runs: 4, fanout_runs: 4, total_queries: 4 },
	];
	const a = computeFanoutAnalysis(breakdown, modelTotals, promptMap);

	it("excludes the sentinel (any case) from every query aggregate", () => {
		expect(a.totalQueries).toBe(4); // the sentinel's 6 + 3 are dropped
		expect(a.uniqueQueries).toBe(1);
		expect(a.topQueries.map((q) => q.query)).toEqual(["best crm software 2026"]);
		expect(a.terms.some((t) => t.term === UNAVAILABLE_SENTINEL)).toBe(false);
		expect(a.topByPrompts.some((q) => q.query === UNAVAILABLE_SENTINEL)).toBe(false);
		expect(a.byPrompt[0].variations.some((v) => v.query === UNAVAILABLE_SENTINEL)).toBe(false);
	});

	it("surfaces sentinel-only providers in the per-model breakdown with zero fan-out", () => {
		const byModel = Object.fromEntries(a.byModel.map((m) => [m.model, m]));
		expect(byModel["openrouter-claude"]).toMatchObject({ totalQueries: 0, fanoutRuns: 0 });
		expect(byModel["openrouter-gpt"]).toMatchObject({ totalQueries: 0, fanoutRuns: 0 });
		expect(byModel.chatgpt.totalQueries).toBe(4);
	});
});

describe("computeFanoutAnalysis: empty input", () => {
	it("returns zeroed totals and empty lists without NaN when nothing ran", () => {
		const a = computeFanoutAnalysis([], [], promptMap);
		expect(a.totalQueries).toBe(0);
		expect(a.uniqueQueries).toBe(0);
		expect(a.totalRuns).toBe(0);
		expect(a.fanoutRuns).toBe(0);
		expect(a.avgQueriesPerFanoutRun).toBe(0);
		expect(a.coverageRate).toBe(0);
		expect(a.topQueries).toEqual([]);
		expect(a.terms).toEqual([]);
		expect(a.wordChanges).toEqual({ added: [], dropped: [], preserved: [] });
		expect(a.byModel).toEqual([]);
		expect(a.byPrompt).toEqual([]);
		expect(a.topByPrompts).toEqual([]);
		expect(a.topByRuns).toEqual([]);
	});

	it("zeroes per-query aggregates when runs exist but no breakdown rows survive filtering", () => {
		const modelTotals: FanoutModelTotalRow[] = [{ model: "chatgpt", runs: 6, fanout_runs: 0, total_queries: 0 }];
		const a = computeFanoutAnalysis([], modelTotals, promptMap);
		expect(a.totalRuns).toBe(6);
		expect(a.totalQueries).toBe(0);
		expect(a.avgQueriesPerFanoutRun).toBe(0); // no divide-by-zero
		expect(a.byModel).toEqual([
			{ model: "chatgpt", runs: 6, fanoutRuns: 0, totalQueries: 0, avgQueriesPerFanoutRun: 0, topQueries: [] },
		]);
	});
});
