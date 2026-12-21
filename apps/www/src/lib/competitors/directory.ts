import { CLOUD_ENTRY_PRICE_USD } from "@workspace/config/plans";
import type { FaqItem } from "@/lib/faqs";
import { newest } from "@/lib/page-dates";
import { CATEGORY_NOUN, indefiniteArticle, isOpenSource } from "./content";
import { competitors, getComparisonSlug, getPopularityRank, graveyardRanking, sortedCompetitors } from "./data";
import {
	type AlternativesCopy,
	CATEGORY_LABELS,
	type CompareExplainer,
	type Competitor,
	type CompetitorCategory,
	ELMO_FEATURES,
	elmoDeclines,
	type FeatureExplainer,
	type FeatureKey,
	getFeatureDescription,
	getFeatureLabel,
	getFeaturePhrase,
	isLowDR,
	isRetired,
} from "./types";

// ---------------------------------------------------------------------------
// Selection helpers
// ---------------------------------------------------------------------------

// Retired tools whose comparison or alternatives pages were earning Search
// Console impressions (October 2026). "{tool} alternatives" is exactly what a
// stranded customer searches, so these keep their pages; the rest only live on
// in the graveyard.
const RETIRED_WITH_SEARCH_DEMAND = new Set([
	"meridian",
	"ai-rank-checker",
	"xfunnel",
	"bear-ai",
	"anvil",
	"hall",
	"peasy",
]);

/** Whether a tool has its own comparison page. */
export function hasComparisonPage(c: Competitor): boolean {
	return !graveyardFate(c) || RETIRED_WITH_SEARCH_DEMAND.has(c.slug);
}

/**
 * The indexed, market-relevant set. Mirrors the filter used by the sitemap and
 * the directory index so the programmatic sub-pages never surface a tool we've
 * decided not to index (shutting down, off-topic, or no real market presence).
 */
export function isIndexed(c: Competitor): boolean {
	return !isRetired(c) && c.category !== "other" && !isLowDR(c) && hasComparisonPage(c);
}

export const indexedCompetitors: Competitor[] = competitors.filter(isIndexed);

export const directoryCompetitors: Competitor[] = sortedCompetitors.filter(
	(c) => !isRetired(c) && c.category !== "other" && hasComparisonPage(c),
);

/** Whether a tool's pages are indexed: comparison, plus alternatives. */
export function hasOwnPages(c: Competitor): boolean {
	return c.category !== "other" && !isLowDR(c) && hasComparisonPage(c);
}

export const competitorsWithOwnPages: Competitor[] = competitors.filter(hasOwnPages);

export function lastChecked(tools: Competitor[]): string | undefined {
	return newest(tools.map((tool) => tool.checkedAt));
}

const byPopularity = (a: Competitor, b: Competitor) => getPopularityRank(a) - getPopularityRank(b);

const PINNED_ALTERNATIVES: Record<string, string[]> = {
	"sight-ai": ["rankspot"],
};

/**
 * Up to `limit` alternatives to `competitor`: the same category (sorted by
 * popularity), then the most prominent trackers from other categories to fill
 * the list out, with any pinned tools taking the final spots. Excludes the tool
 * itself and anything we don't index.
 */
export function getAlternatives(competitor: Competitor, limit = 6): Competitor[] {
	const pinnedSlugs = new Set(PINNED_ALTERNATIVES[competitor.slug]);
	const pinned = indexedCompetitors.filter((c) => pinnedSlugs.has(c.slug)).slice(0, limit);
	const candidates = indexedCompetitors.filter((c) => c.slug !== competitor.slug && !pinnedSlugs.has(c.slug));
	const sameCategory = candidates.filter((c) => c.category === competitor.category).sort(byPopularity);
	const backfill = candidates.filter((c) => c.category !== competitor.category).sort(byPopularity);
	return [...[...sameCategory, ...backfill].slice(0, limit - pinned.length), ...pinned];
}

// --- Competitor-vs-competitor pairs ------------------------------------------

// The tools searchers most often pit against each other in AI answer engines:
// the funded AEO leaders plus the big SEO suites that added AI search tracking.
// Every unordered pair below becomes a generated /compare/{a}-vs-{b} page.
const COMPARE_SLUGS = [
	"profound",
	"peec-ai",
	"airops",
	"scrunch",
	"otterly-ai",
	"athenahq",
	"ahrefs-brand-radar",
	"hubspot-aeo-grader",
	"semrush-ai-toolkit",
	"rankshift",
] as const;

const comparePairCompetitors: Competitor[] = COMPARE_SLUGS.map((slug) =>
	competitors.find((c) => c.slug === slug),
).filter((c): c is Competitor => Boolean(c));

/** Every unordered pair of the allowlisted tools, more-popular tool first. */
export const comparePairs: [Competitor, Competitor][] = (() => {
	const sorted = [...comparePairCompetitors].sort(byPopularity);
	const pairs: [Competitor, Competitor][] = [];
	for (let i = 0; i < sorted.length; i++) {
		for (let j = i + 1; j < sorted.length; j++) {
			pairs.push([sorted[i], sorted[j]]);
		}
	}
	return pairs;
})();

export function comparePairSlug(a: Competitor, b: Competitor): string {
	return `${a.slug}-vs-${b.slug}`;
}

const pairBySlug = new Map<string, [Competitor, Competitor]>(
	comparePairs.map((pair) => [comparePairSlug(pair[0], pair[1]), pair]),
);

function getComparePair(slug: string): [Competitor, Competitor] | undefined {
	return pairBySlug.get(slug);
}

// --- Feature slices ----------------------------------------------------------

/** Clean URL slugs for each feature key. */
export const FEATURE_SLUGS: Record<FeatureKey, string> = {
	multiLlmTracking: "multi-llm-tracking",
	chatgpt: "chatgpt",
	googleAiOverviews: "google-ai-overviews",
	googleAiMode: "google-ai-mode",
	gemini: "gemini",
	perplexity: "perplexity",
	copilot: "microsoft-copilot",
	bingAi: "bing-ai",
	claude: "claude",
	grok: "grok",
	deepseek: "deepseek",
	metaAi: "meta-ai",
	anyModel: "any-model",
	uiCapture: "real-ui-answers",
	byoKeys: "bring-your-own-keys",
	visibilityScore: "visibility-score",
	citationAnalytics: "citation-analytics",
	competitorBenchmarking: "competitor-benchmarking",
	brandMentionTracking: "brand-mention-tracking",
	promptVolumeEstimates: "prompt-volume-estimates",
	sentimentAnalysis: "sentiment-analysis",
	queryFanOut: "query-fan-out",
	crawlerAnalytics: "ai-crawler-analytics",
	geographicTracking: "geographic-tracking",
	socialMediaTracking: "social-media-tracking",
	shoppingTracking: "shopping-tracking",
	multiLanguage: "multi-language",
	actionRecommendations: "action-recommendations",
	contentGapAnalysis: "content-gap-analysis",
	siteAudits: "site-audits",
	keywordResearch: "ai-keyword-research",
	emailAlerts: "email-alerts",
	dataExportApi: "data-export-api",
	typescriptSdk: "typescript-sdk",
	pythonSdk: "python-sdk",
	mcpServer: "mcp-server",
	biConnectors: "bi-connectors",
	whiteLabelAgency: "white-label",
	openSource: "open-source",
	contentGeneration: "content-generation",
};

const featureKeyBySlug = new Map<string, FeatureKey>(
	(Object.entries(FEATURE_SLUGS) as [FeatureKey, string][]).map(([key, slug]) => [slug, key]),
);

export function getFeatureKeyBySlug(slug: string): FeatureKey | undefined {
	return featureKeyBySlug.get(slug);
}

/** Indexed tools that have a given feature, most popular first. */
export function toolsWithFeature(key: FeatureKey): Competitor[] {
	return indexedCompetitors.filter((c) => c.features[key] === true).sort(byPopularity);
}

/**
 * Feature slices worth publishing. We skip a slice when too few indexed tools
 * have the feature — a near-empty "tools with X" page is thin by definition.
 */
export const MIN_TOOLS_FOR_FEATURE_PAGE = 4;

export function indexableFeatureKeys(): FeatureKey[] {
	return (Object.keys(FEATURE_SLUGS) as FeatureKey[]).filter(
		(key) => toolsWithFeature(key).length >= MIN_TOOLS_FOR_FEATURE_PAGE,
	);
}

// --- Graveyard ---------------------------------------------------------------

export type GraveyardFate = "shut-down" | "pivoted" | "acquired";

export function graveyardFate(c: Competitor): GraveyardFate | undefined {
	if (c.status === "defunct" || c.status === "shutting-down") return "shut-down";
	if (c.status === "pivoted") return "pivoted";
	if (c.status === "acquired" && c.fate) return "acquired";
	return undefined;
}

/** Tools that shut down, pivoted, or were bought, best known first. */
export const graveyardTools: Competitor[] = competitors
	.filter((c) => graveyardFate(c) && c.category !== "other")
	// Tools with no surviving screenshot go last, since their tombstones are bare.
	.sort(
		(a, b) => Number(a.noScreenshot ?? false) - Number(b.noScreenshot ?? false) || graveyardRank(a) - graveyardRank(b),
	);

function graveyardRank(c: Competitor): number {
	const rank = graveyardRanking.indexOf(c.slug);
	return rank === -1 ? graveyardRanking.length : rank;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Fate dates are as precise as the evidence: a year, a month, or a day. */
export function formatFateDate(date: string): string {
	const [year, month, day] = date.split("-");
	if (!month) return year;
	const name = MONTHS[Number(month) - 1];
	return day ? `${name} ${Number(day)}, ${year}` : `${name} ${year}`;
}

// --- Category slices ---------------------------------------------------------

export const CATEGORY_SLUGS: Partial<Record<CompetitorCategory, string>> = {
	tracking: "tracking",
	content: "content-generation",
	"api-developer": "api",
	ecommerce: "ecommerce",
	"seo-traditional": "seo",
	"open-source": "open-source",
};

/** Reader-friendly H1/title phrasing per category (better than the bare label). */
export const CATEGORY_HEADINGS: Record<CompetitorCategory, string> = {
	tracking: "AI visibility tracking tools",
	content: "AI content optimization tools",
	"api-developer": "AI visibility APIs for developers",
	ecommerce: "AI visibility tools for e-commerce",
	"seo-traditional": "SEO platforms with AI search tracking",
	"open-source": "Open-source AI visibility tools",
	other: "AI visibility tools",
};

const categoryBySlug = new Map<string, CompetitorCategory>(
	(Object.entries(CATEGORY_SLUGS) as [CompetitorCategory, string][]).map(([cat, slug]) => [slug, cat]),
);

export function getCategoryBySlug(slug: string): CompetitorCategory | undefined {
	return categoryBySlug.get(slug);
}

export function toolsInCategory(category: CompetitorCategory): Competitor[] {
	return indexedCompetitors.filter((c) => c.category === category).sort(byPopularity);
}

export const indexableCategories = (Object.keys(CATEGORY_SLUGS) as CompetitorCategory[]).filter(
	(cat) => toolsInCategory(cat).length >= 2,
);

/**
 * Every open-source tool we track, most popular first. Unlike the other slices
 * this intentionally includes low-DR projects: the open-source space is small
 * and early, and a page about it should show the real (if niche) options rather
 * than hide them behind the usual market-presence gate. Shut-down tools are
 * still excluded.
 */
export function openSourceTools(): Competitor[] {
	return competitors.filter((c) => !isRetired(c) && isOpenSource(c)).sort(byPopularity);
}

// ---------------------------------------------------------------------------
// Prose helpers (kept humanizer-clean: no em dashes, varied rhythm, only
// claims that come from fields we actually store)
// ---------------------------------------------------------------------------

function formatList(names: string[], max = 3, more = true): string {
	const shown = names.slice(0, max);
	const extra = names.length - shown.length;
	let joined: string;
	if (shown.length <= 1) joined = shown[0] ?? "";
	else if (shown.length === 2) joined = `${shown[0]} and ${shown[1]}`;
	else joined = `${shown.slice(0, -1).join(", ")}, and ${shown[shown.length - 1]}`;
	if (more && extra > 0) return `${joined}, plus ${extra} more`;
	return joined;
}

function featuresOf(c: Competitor): Set<FeatureKey> {
	const set = new Set<FeatureKey>();
	for (const key of Object.keys(FEATURE_SLUGS) as FeatureKey[]) {
		if (c.features[key]) set.add(key);
	}
	return set;
}

/** Labels a has that b lacks. */
function featureGap(a: Competitor, b: Competitor): string[] {
	const bs = featuresOf(b);
	return [...featuresOf(a)].filter((k) => !bs.has(k)).map((k) => getFeatureLabel(k));
}

const CATEGORY_BLURB: Record<CompetitorCategory, string> = {
	tracking:
		"Tracking how AI engines mention and cite your brand is the whole product here, not a feature bolted onto something larger.",
	content:
		"These lead with content. They generate or rewrite pages for AI consumption, and most layer visibility tracking on top.",
	"api-developer":
		"These are API-first. You pull AI search and citation data into your own product or dashboards instead of logging into theirs.",
	ecommerce: "These focus on products: whether AI shopping answers and buying-guide queries surface your catalog.",
	"seo-traditional":
		"These are established SEO platforms that added AI search tracking to an existing rank-tracking suite.",
	"open-source": "These are open source. You can read the code, self-host, and check how each number is produced.",
	other: "These tools sit adjacent to AI visibility tracking.",
};

// --- Alternatives ------------------------------------------------------------

const MOST_REPLACED = new Set(["profound", "peec-ai", "otterly-ai"]);

const MOST_REPLACED_LINE =
	"Elmo is an open-source alternative to Profound, Peec AI, and OtterlyAI, so the same setup replaces whichever of the three you use today.";

export function isMostReplaced(c: Competitor): boolean {
	return MOST_REPLACED.has(c.slug);
}

export function getAlternativesVerdict(c: Competitor): string {
	const noun = CATEGORY_NOUN[c.category];
	const fate = graveyardFate(c);
	if (fate && c.fate) {
		const gone =
			fate === "acquired" ? "is no longer sold on its own" : "is no longer available as an AI visibility tool";
		return `${c.name} ${gone}. ${c.fate.summary} If you are moving off it, Elmo is the open-source alternative: a free, self-hostable AI visibility platform that can't be shut down or sold out from under you, because the code is yours to keep running.`;
	}
	const open = isOpenSource(c);
	if (open) {
		return `The best open-source alternative to ${c.name} is Elmo: a free, self-hostable AI visibility platform you can read, run, and audit. Like ${c.name} it is open source, and it focuses on transparent, independently verifiable tracking of how ChatGPT, Google AI Overviews and AI Mode, Gemini, Perplexity, Bing AI Mode, and Claude mention and cite your brand, with white-label support for agencies.`;
	}
	const verdict = `The best free, open-source alternative to ${c.name} is Elmo. ${c.name} is ${indefiniteArticle(noun)} ${noun} tool, and like most of the field it is closed-source and hosted. Elmo you self-host for free: no license fee and no per-seat pricing, and you can audit exactly how every visibility metric is built while keeping your prompts and data in-house.`;
	return MOST_REPLACED.has(c.slug) ? `${verdict} ${MOST_REPLACED_LINE}` : verdict;
}

function usdPerMonth(c: Competitor | undefined): number | undefined {
	const match = c?.pricing?.startingPrice?.match(/^\$(\d+)\/mo$/);
	return match ? Number(match[1]) : undefined;
}

function llmPulseAlternativesCopy(c: Competitor, alts: Competitor[]): AlternativesCopy | undefined {
	const bySlug = new Map(alts.map((a) => [a.slug, a]));
	const peec = usdPerMonth(bySlug.get("peec-ai"));
	const athena = usdPerMonth(bySlug.get("athenahq"));
	const otterly = usdPerMonth(bySlug.get("otterly-ai"));
	const evertune = usdPerMonth(bySlug.get("evertune"));
	const llmPulseEur = c.pricing?.startingPrice?.match(/^EUR(\d+)\/mo$/)?.[1];
	// The copy names these tools and their prices, so it only applies while they are all on the page.
	if (
		!bySlug.has("profound") ||
		!bySlug.has("brandlight") ||
		peec === undefined ||
		athena === undefined ||
		otterly === undefined ||
		evertune === undefined ||
		llmPulseEur === undefined
	) {
		return undefined;
	}
	const lowest = Math.min(...alts.map(usdPerMonth).filter((price): price is number => price !== undefined));
	const count = alts.length + 1;
	return {
		metaTitle: `${count} Best LLM Pulse Alternatives: Free & Paid, Compared · Elmo`,
		metaDescription: `Compare ${count} LLM Pulse alternatives: free open-source Elmo, plus paid tools from $${lowest}/mo, with pricing context, agency fit, and API options in one place.`,
		lead: `Looking for an LLM Pulse alternative? Elmo is the free, open-source pick: you self-host it, pay no license or per-seat fees, and can read exactly how every visibility metric is calculated. The rest of this page covers the paid, hosted options, including Profound, Peec AI, and OtterlyAI, with entry prices from $${lowest} a month.`,
		about: {
			heading: "About LLM Pulse and what it costs",
			body: `LLM Pulse is a hosted, closed-source AI visibility tracker. It monitors how AI engines like ChatGPT, Gemini, Google AI Mode, Google AI Overviews, and Perplexity mention and cite your brand, with weekly or monthly prompt tracking and plans covering visibility, share of voice, mentions and citations. Paid plans start at EUR ${llmPulseEur} per month on its [pricing page](https://llmpulse.ai/pricing), and a REST API, CLI, and SDKs are available on its Scale tier and above, according to [its API documentation](https://llmpulse.ai/api-docs). Because it is hosted and closed-source, you cannot audit how its metrics are computed or keep the tracking data on your own infrastructure.`,
		},
		pitch: `Elmo tracks how ChatGPT, Google AI Overviews and AI Mode, Gemini, Perplexity, Bing AI Mode, and Claude mention and cite your brand. It is open source, so you can self-host it for free, keep your prompts and data in-house, and read exactly how each metric is calculated. There is no per-seat pricing and no lock-in. If you would rather not run it yourself, managed Elmo Cloud hosting starts at $${CLOUD_ENTRY_PRICE_USD} a month.`,
		cta: `Ready to try it? [Sign up to start using Elmo Cloud](/), or see the [Elmo vs LLM Pulse head-to-head comparison](${elmoComparisonPath(c)}).`,
		blurbs: {
			profound:
				"Profound is an AI marketing suite with answer engine tracking, prompt volume estimates, and agents. It fits larger teams that want visibility tracking bundled with broader marketing tools. Pricing is not published here, so expect a quote.",
			"peec-ai": `A $21M-funded Berlin AI visibility tracker with actions, an agent, and a Data Studio connector. Paid plans start at $${peec} a month, which puts it in the middle of this list on price.`,
			athenahq: `Credit-based AI search tracking with content, site health, and shopping tools. There is a free tier to try, and paid plans start at $${athena} a month, the highest published entry price on this page.`,
			"otterly-ai": `Self-serve, credit-based AI search monitoring from $${otterly} a month, on engines you pick from 11. At that entry price it is the cheapest paid option on this page.`,
			brandlight:
				"A managed enterprise AI visibility platform with content, shopping, and AI ads modules. Pricing is not published here, so it works on a sales-led basis rather than self-serve signup.",
			evertune: `An AI visibility and GEO platform that uses consumer panel data alongside prompt tracking. Paid plans start at $${evertune} a month.`,
		},
		sections: [
			{
				heading: "Cheaper than LLM Pulse?",
				body: `Two options on this page cost less than a typical paid LLM Pulse plan. Elmo is free if you self-host it: you pay only for your own infrastructure and the AI provider keys you choose. OtterlyAI starts at $${otterly} a month, and Elmo's managed cloud also starts at $${CLOUD_ENTRY_PRICE_USD} a month. For Elmo's current plans, see [Elmo pricing](/pricing).`,
			},
			{
				heading: "LLM Pulse alternatives for agencies",
				body: "Agencies need to track AI visibility for many clients without a per-seat charge on every account, and ideally under their own brand. Elmo handles this with white-label deployments, so you can offer the platform to clients as your own product. Read more on [AI visibility software for agencies](/aeo-for/agencies).",
			},
		],
		faqs: [
			{
				question: "Does LLM Pulse have an API?",
				answer:
					"Yes. LLM Pulse offers a REST API, CLI, and SDKs on its Scale tier and above, with no monthly request cap. If API access is your priority, our AI visibility tools with API access list compares which alternatives expose their data this way; Elmo offers API, SDK, and MCP access too.",
				links: [
					{
						text: "AI visibility tools with API access",
						href: `/ai-visibility-tools/features/${FEATURE_SLUGS.dataExportApi}`,
					},
				],
			},
			{
				question: "What do LLM Pulse alternatives cost?",
				answer: `They range from free to enterprise quotes. Elmo is free to self-host, with managed cloud from $${CLOUD_ENTRY_PRICE_USD} a month. Among the paid tools, OtterlyAI starts at $${otterly} a month, Evertune at $${evertune}, Peec AI at $${peec}, and AthenaHQ at $${athena} with a free tier. Profound and Brandlight do not publish entry pricing on this page.`,
			},
		],
		closing: {
			heading: "When LLM Pulse is still a good choice",
			body: "Switching tools costs time too. If LLM Pulse already covers the engines and reports you need and its pricing fits your budget, you do not have to move. The alternatives above matter most when self-hosting, transparent metrics, lower price, or multi-client white-label use is what you need and your current setup does not provide it.",
		},
	};
}

const ALTERNATIVES_COPY: Record<string, (c: Competitor, alts: Competitor[]) => AlternativesCopy | undefined> = {
	"llm-pulse": llmPulseAlternativesCopy,
};

export function getAlternativesCopy(c: Competitor, alts: Competitor[]): AlternativesCopy | undefined {
	return ALTERNATIVES_COPY[c.slug]?.(c, alts);
}

export function getAlternativesFaqs(c: Competitor, alts: Competitor[]): FaqItem[] {
	const names = alts.map((a) => a.name);
	const open = isOpenSource(c);
	const extra = getAlternativesCopy(c, alts)?.faqs ?? [];
	return [
		{
			question: `What are the best alternatives to ${c.name}?`,
			answer: `The closest alternatives to ${c.name} are other ${CATEGORY_LABELS[c.category].toLowerCase()} tools such as ${formatList(names)}. Elmo is the open-source pick: you self-host it for free and track how every major AI answer engine mentions and cites your brand.`,
		},
		{
			question: `Is there a free alternative to ${c.name}?`,
			answer: `Yes. Elmo is free and open source to self-host. There is no license fee and no per-seat pricing, so you only pay for your own infrastructure and the AI provider keys you choose to use.`,
		},
		{
			question: `Is there an open-source alternative to ${c.name}?`,
			answer: open
				? `${c.name} is itself open source, and so is Elmo. Elmo is built specifically for self-hosted, independently verifiable AI visibility tracking, so you can audit how each metric is calculated and run it on your own infrastructure.`
				: `Yes. Elmo is an open-source, self-hostable AI visibility platform. You can read every line of code, run it on your own infrastructure, and verify each metric, which a closed product like ${c.name} cannot offer.${MOST_REPLACED.has(c.slug) ? ` ${MOST_REPLACED_LINE}` : ""}`,
		},
		{
			question: `Why switch from ${c.name} to Elmo?`,
			answer: `The main reasons are ownership and transparency. With Elmo you keep your prompts and visibility history in-house, avoid vendor lock-in, and can see exactly how scores are computed. The self-hosted core is free and managed cloud hosting starts at $29 a month.`,
		},
		...extra,
	];
}

// --- Competitor-vs-competitor pairs ------------------------------------------

function getPairVerdict(a: Competitor, b: Competitor): string {
	const sameCat = a.category === b.category;
	const clause = sameCat ? `${CATEGORY_NOUN[a.category]} tools` : "AI visibility tools";
	return `${a.name} and ${b.name} are both ${clause} that measure how AI answer engines describe your brand. ${a.name} is pitched as "${a.tagline}". ${b.name} leans on "${b.tagline}". Both are closed and hosted, so neither lets you see how its scores are built. Elmo tracks the same engines as an open-source tool you run yourself, which makes it the third option worth weighing here.`;
}

const compareExplainers: Record<string, CompareExplainer> = {
	"profound-vs-hubspot-aeo-grader": {
		heading: "What Is the HubSpot AEO Grader?",
		paragraphs: [
			"[HubSpot's AEO tool](https://www.hubspot.com/products/aeo) includes a free grader alongside prompt tracking, share of voice, and citation tracking. The grader is a quick, one-off check: you run it once and get a snapshot of how AI engines see your brand at that moment. That makes it a useful starting point if you want a fast answer.",
			"A one-off grade tells you where you stand today, but it cannot show whether things are getting better or worse week to week. For that you need ongoing tracking across the engines your buyers actually use, with history you can compare over time. If you want to see how Elmo's approach differs from HubSpot's, read the [Elmo vs HubSpot AEO comparison](/ai-visibility-tools/elmo-vs-hubspot-aeo-grader), or [compare AI visibility tools head-to-head](/ai-visibility-tools/compare) more broadly. You can also try an open-source option like [Elmo](/) yourself.",
		],
		summary: "See what HubSpot's free AEO grader does and when a dedicated tracker like Elmo is worth it.",
		faqNote: "HubSpot AEO also offers a free grader for a quick one-off check",
	},
};

export function getCompareExplainer(slug: string): CompareExplainer | undefined {
	return compareExplainers[slug];
}

const PAIRS_WITH_ONWARD_LINKS = new Set(["profound-vs-airops"]);

/** Whether a pair page also points readers to each tool's alternatives page and its Elmo comparison. */
export function hasOnwardLinks(a: Competitor, b: Competitor): boolean {
	return PAIRS_WITH_ONWARD_LINKS.has(comparePairSlug(a, b)) || isMostReplaced(a) || isMostReplaced(b);
}

export function alternativesPath(c: Competitor): string {
	return `/ai-visibility-tools/alternatives/${c.slug}`;
}

export function elmoComparisonPath(c: Competitor): string {
	return `/ai-visibility-tools/${getComparisonSlug(c)}`;
}

function getPairFaqs(a: Competitor, b: Competitor): FaqItem[] {
	const aGap = featureGap(a, b);
	const bGap = featureGap(b, a);

	const overlap =
		a.category === b.category
			? `${a.name} and ${b.name} are both ${CATEGORY_NOUN[a.category]} tools, so they overlap on the core job of measuring how AI answer engines mention and cite your brand.`
			: `${a.name} is ${indefiniteArticle(CATEGORY_NOUN[a.category])} ${CATEGORY_NOUN[a.category]} tool, while ${b.name} is ${indefiniteArticle(CATEGORY_NOUN[b.category])} ${CATEGORY_NOUN[b.category]} tool, so they come at AI visibility from different angles.`;

	// Name a couple of distinguishing capabilities per side, drawn from the
	// feature matrix. No pricing: we don't track reliable current prices.
	const featureBits: string[] = [];
	if (aGap.length) featureBits.push(`${a.name} stands out for ${formatList(aGap, 2, false)}`);
	if (bGap.length) featureBits.push(`${b.name} adds ${formatList(bGap, 2, false)}`);
	const featureSentence = featureBits.length ? ` On features, ${featureBits.join(", while ")}.` : "";
	const faqNote = compareExplainers[comparePairSlug(a, b)]?.faqNote;
	const closing = faqNote ? `Both are closed-source and hosted, and ${faqNote}` : "Both are closed-source and hosted";
	const onward = hasOnwardLinks(a, b);
	const elmoVsA = `Elmo vs ${a.name}`;
	const elmoVsB = `Elmo vs ${b.name}`;

	return [
		{
			question: `What is the difference between ${a.name} and ${b.name}?`,
			answer: `${overlap}${featureSentence} ${closing}.`,
		},
		{
			question: `Is ${a.name} or ${b.name} better for AI visibility tracking?`,
			answer: `Neither is simply better; it depends on your priorities. Both track how AI engines mention and cite your brand across the major models, so the decision comes down to which feature set and workflow suit your team. Since both are proprietary and hosted, it is also worth trying an open-source option like Elmo, which you can self-host and audit before committing.`,
		},
		{
			question: `Is there an open-source alternative to ${a.name} and ${b.name}?`,
			answer: `Yes. Elmo is an open-source AI visibility platform you can self-host for free. It tracks mentions, citations, and competitor share across ChatGPT, Google AI Overviews and AI Mode, Gemini, Perplexity, Bing AI Mode, and Claude, and every metric is auditable in the code.${onward ? ` For a deeper head-to-head, see ${elmoVsA} and ${elmoVsB}.` : ""}`,
			...(onward && {
				links: [
					{ text: elmoVsA, href: elmoComparisonPath(a) },
					{ text: elmoVsB, href: elmoComparisonPath(b) },
				],
			}),
		},
	];
}

// --- Multi-way comparison sets -----------------------------------------------

// Curated 3+ tool comparisons, seeded from real multi-way demand in AI answer
// engines (grounding queries that pit several named tools against each other,
// e.g. "Profound vs Ahrefs Brand Radar vs HubSpot AEO vs Rankshift vs Scrunch").
// Authored order is preserved so the H1 and slug track how people phrase the
// query. Each set resolves through the same /compare/{slug} route as the pairs.
const COMPARE_SET_SLUGS: string[][] = [
	["profound", "ahrefs-brand-radar", "hubspot-aeo-grader", "rankshift", "scrunch"],
	["peec-ai", "hubspot-aeo-grader", "profound", "ahrefs-brand-radar", "semrush-ai-toolkit"],
	["scrunch", "hubspot-aeo-grader", "profound", "semrush-ai-toolkit", "otterly-ai"],
];

export const compareSets: Competitor[][] = COMPARE_SET_SLUGS.map((slugs) =>
	slugs.map((slug) => competitors.find((c) => c.slug === slug)).filter((c): c is Competitor => Boolean(c)),
).filter((set) => set.length >= 3);

export function compareSetSlug(tools: Competitor[]): string {
	return tools.map((t) => t.slug).join("-vs-");
}

const setBySlug = new Map<string, Competitor[]>(compareSets.map((set) => [compareSetSlug(set), set]));

function getCompareSet(slug: string): Competitor[] | undefined {
	return setBySlug.get(slug);
}

function getSetVerdict(tools: Competitor[]): string {
	const list = formatList(
		tools.map((t) => t.name),
		tools.length,
		false,
	);
	const cats = new Set(tools.map((t) => t.category));
	const angle =
		cats.has("seo-traditional") && cats.has("tracking")
			? " They come at it from different angles: some are dedicated AI visibility trackers, others are established SEO suites that added AI search monitoring."
			: "";
	return `${list} all measure how AI answer engines mention and cite your brand.${angle} Every one of them is closed-source and hosted, so you cannot audit how its scores are built. Elmo tracks the same engines as an open-source tool you run yourself, so it belongs in this comparison as the transparent, self-hostable option.`;
}

function getSetFaqs(tools: Competitor[]): FaqItem[] {
	const names = tools.map((t) => t.name);
	const list = formatList(names, names.length, false);
	const free = tools.filter((t) => t.pricing?.hasFree).map((t) => t.name);
	return [
		{
			question: `Which is the best tool for AI visibility among ${list}?`,
			answer: `There is no single best pick; it depends on the answer engines you track, your budget, and whether you want a dedicated tracker or an add-on to an SEO suite. All of them are closed and hosted, so it is worth also trying Elmo, an open-source alternative you can self-host for free and audit before you commit.`,
		},
		{
			question: `Which of these AI visibility tools is free or open source?`,
			answer: free.length
				? `Among ${list}, ${formatList(free, free.length, false)} offer a free option, though free tiers are usually limited in the engines or history they cover. For a fully free, open-source option, Elmo is self-hostable at no license cost and every metric is auditable in the code.`
				: `Most of these (${list}) are paid, hosted products. Elmo is the free, open-source option: self-host it at no license cost, with no per-seat pricing, and audit exactly how each metric is built.`,
		},
		{
			question: `How do ${list} differ?`,
			answer: `They differ mainly in focus and delivery: dedicated AI visibility trackers versus SEO suites that bolted on AI search monitoring, plus which answer engines, languages, and analytics each one covers. The feature table on this page compares them side by side, with Elmo, the open-source option, included as a reference point.`,
		},
	];
}

// --- Compare route dispatch (pairs and sets share one /compare/{slug} route) --

export function getCompareEntry(slug: string): Competitor[] | undefined {
	const pair = getComparePair(slug);
	if (pair) return pair;
	return getCompareSet(slug);
}

export function getCompareVerdict(tools: Competitor[]): string {
	const [a, b] = tools;
	return a && b && tools.length === 2 ? getPairVerdict(a, b) : getSetVerdict(tools);
}

export function getCompareFaqs(tools: Competitor[]): FaqItem[] {
	const [a, b] = tools;
	return a && b && tools.length === 2 ? getPairFaqs(a, b) : getSetFaqs(tools);
}

// --- Feature slices ----------------------------------------------------------

/** A feature label for mid-sentence use: lowercased, but acronyms like AI and MCP keep their case. */
export function featurePhrase(key: FeatureKey): string {
	const phrase = getFeaturePhrase(key);
	if (phrase) return phrase;
	return getFeatureLabel(key).replace(/\b[A-Z][a-z]+\b/g, (word) => word.toLowerCase());
}

export function getFeatureVerdict(key: FeatureKey, tools: Competitor[]): string {
	const label = featurePhrase(key);
	const desc = getFeatureDescription(key);
	const names = tools.map((t) => t.name);
	const elmoHas = ELMO_FEATURES[key] === true;
	const elmoLine = elmoHas
		? `Elmo includes it too, as an open-source tool you can self-host for free.`
		: elmoDeclines(key)
			? `Elmo leaves it out on purpose: the platform's terms don't permit collecting this data, so read the caveat below before relying on it.`
			: `Elmo concentrates on core, verifiable tracking and does not include this, so if it is essential the tools below are the better fit.`;
	return `${tools.length} of the AI visibility tools we track offer ${label}, including ${formatList(names)}. ${desc}. ${elmoLine}`;
}

const featureExplainers: Partial<Record<FeatureKey, (tools: Competitor[]) => FeatureExplainer>> = {
	chatgpt: (tools) => ({
		sections: [
			{
				heading: "What a ChatGPT rank tracker measures",
				blocks: [
					"A ChatGPT rank tracker runs a set of prompts against ChatGPT on a schedule and records what comes back. Tools differ in what they log, but most on this page check some mix of five things:",
					[
						"Whether your brand appears in the answer at all",
						"Where it appears: first mention, further down, or never named",
						"How the answer describes you, including sentiment",
						"Which sources ChatGPT cites, so you know which pages to update or pitch",
						"How competitors show up for the same prompts",
					],
					"Elmo covers this through its [AI visibility tracking](/features/ai-visibility-tracking), and because it is open source you can check exactly how it measures visibility instead of taking a vendor's word for it.",
				],
			},
			{
				heading: "How to choose a ChatGPT tracker",
				blocks: [
					`With ${tools.length} tools claiming ChatGPT tracking, price and coverage are what separate them. Five criteria to compare:`,
					[
						"**Engine coverage.** If you only care about ChatGPT, any tool here qualifies. If you also want Gemini, Perplexity, Claude, or Google's AI results, check each tool's engine count: several tools on this page track five engines, and Rankscale tracks seventeen. See our [LLM trackers compared across engines](/ai-visibility-tools/features/multi-llm-tracking) for the full multi-engine picture.",
						"**Prompt coverage.** More prompts per plan means more chances to catch changes. Several tools, like Trackerly, lead with high prompt limits; others, like Attensira, deliberately run smaller prompt sets.",
						"**Data method.** Some tools query engines through APIs, others collect answers from the live consumer apps (Promptwatch works this way), and a few, like Qwairy, report API and UI results separately. Answers can differ between the two, so ask how a tool collects its data.",
						"**Pricing.** Entry prices on this page run from $9/mo (AEO Vision) to $1,597/mo (AEO Engine), with managed agency services at the top of that range. Several tools offer free tiers, and Elmo is free to self-host.",
						"**Export.** If you report to clients or a dashboard, check for connectors: Peec AI offers a Data Studio connector and LLM Pulse a Looker Studio connector. Others rely on CSV export or an API.",
					],
				],
			},
		],
		faqs: [
			{
				question: "Is there a free ChatGPT rank tracker?",
				answer:
					"Yes. Elmo is open source and self-hostable for free, and several tools on this page advertise free tiers, including Promptwatch, AthenaHQ, Waikay, Xofu, Amplitude, RankLens, BrandPeek, and Quno. For a deeper walkthrough, see our guide to free AI visibility tools and free ChatGPT brand monitoring.",
				links: [
					{
						text: "free AI visibility tools and free ChatGPT brand monitoring",
						href: "/blog/free-ai-visibility-tools",
					},
				],
			},
		],
	}),
};

export function getFeatureExplainer(key: FeatureKey, tools: Competitor[]): FeatureExplainer | undefined {
	return featureExplainers[key]?.(tools);
}

export function getFeatureFaqs(key: FeatureKey, tools: Competitor[]): FaqItem[] {
	const label = featurePhrase(key);
	const names = tools.map((t) => t.name);
	const elmoHas = ELMO_FEATURES[key] === true;
	return [
		{
			question: `Which AI visibility tools offer ${label}?`,
			answer: `${formatList(names, 5)} all offer ${label}. The full feature matrix on this page shows how each one compares.`,
		},
		{
			question: `What is ${label} in AI visibility tools?`,
			answer: `${getFeatureDescription(key)}. It is one of the capabilities buyers weigh when choosing an AI visibility or answer engine optimization tool.`,
		},
		{
			question: `Does Elmo support ${label}?`,
			answer: elmoHas
				? `Yes. Elmo supports ${label}, and because it is open source you can verify exactly how it works and self-host it for free.`
				: elmoDeclines(key)
					? `No, on purpose. The platform only answers signed-in users and its terms prohibit scraping, so Elmo doesn't collect this data. Ask any vendor that offers ${label} how it is collected and whether it is authorized.`
					: `Not currently. Elmo focuses on transparent, independently verifiable tracking of mentions, citations, and competitor share. If ${label} is a hard requirement, the tools listed here cover it.`,
		},
		...(getFeatureExplainer(key, tools)?.faqs ?? []),
	];
}

// --- Category slices ---------------------------------------------------------

export function getCategoryVerdict(category: CompetitorCategory, tools: Competitor[]): string {
	const names = tools.map((t) => t.name);
	return `The ${CATEGORY_LABELS[category].toLowerCase()} category covers ${tools.length} of the tools we track, including ${formatList(names)}. ${CATEGORY_BLURB[category]} Elmo is the open-source option in this space: self-host it for free and audit how every number is built.`;
}

export function getCategoryFaqs(category: CompetitorCategory, tools: Competitor[]): FaqItem[] {
	const names = tools.map((t) => t.name);
	const label = CATEGORY_LABELS[category].toLowerCase();
	return [
		{
			question: `What are the best ${label} tools for AI visibility?`,
			answer: `Tools in the ${label} category include ${formatList(names, 5)}. This page compares them feature by feature so you can match one to your needs.`,
		},
		{
			question: `Is there an open-source ${label} tool?`,
			answer: `Elmo is an open-source AI visibility platform you can self-host for free. It tracks how ChatGPT, Google AI Overviews and AI Mode, Gemini, Perplexity, Bing AI Mode, and Claude mention and cite your brand, with every metric open to inspection.`,
		},
	];
}

/**
 * Category-tailored pitch for the "Elmo: the open-source alternative" banner.
 * Each one frames Elmo against what that category actually leads with, so the
 * CTA reads as specific to the page rather than a generic blurb.
 */
const CATEGORY_ELMO_PITCH: Record<CompetitorCategory, string> = {
	tracking:
		"Elmo does the same core job as the tools on this page: it measures how AI engines mention and cite your brand. The difference is that it is open source. You can self-host it for free, keep your prompts and history on your own infrastructure, and check exactly how each score is built instead of trusting a number from a closed dashboard.",
	content:
		"Most tools in this category lead with content generation. Elmo takes a narrower path and focuses on transparent tracking, so you can measure how AI engines mention and cite your brand before you decide what to publish. It is open source and self-hosted, with no per-seat fees and no scores you cannot inspect.",
	"api-developer":
		"The tools here are API-first. Elmo gives you the data and the code: self-host the whole platform, read how every metric is produced, and pull mentions and citations into your own dashboards without paying per call or depending on a pipeline you cannot see.",
	ecommerce:
		"Elmo tracks how ChatGPT, Google AI Overviews and AI Mode, Gemini, Perplexity, Bing AI Mode, and Claude describe your brand across the major engines. It is the open-source choice in this space, so you run it yourself for free and verify every number rather than trusting a hosted score.",
	"seo-traditional":
		"The platforms in this category bolted AI search tracking onto an existing SEO suite. Elmo was built for the AI layer from the start, and it is open source, so you can self-host it for free and confirm how each visibility metric is calculated instead of taking a bundled feature on faith.",
	"open-source":
		"Like the other projects here, Elmo is open source, so you can read the code and run it yourself. It is built specifically for verifiable AI visibility tracking across ChatGPT, Google AI Overviews and AI Mode, Gemini, Perplexity, Bing AI Mode, and Claude, and it adds white-label support for agencies with no per-seat pricing.",
	other:
		"Elmo is the open-source AI visibility platform in this directory. Self-host it for free, keep your data in-house, and verify how it tracks the way AI engines mention and cite your brand.",
};

export function getCategoryElmoPitch(category: CompetitorCategory): string {
	return CATEGORY_ELMO_PITCH[category];
}
