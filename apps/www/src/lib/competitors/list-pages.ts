import { PLAN_KEYS, PLANS, type PlanDefinition, PREMIUM_MODELS, sellsPremium } from "@workspace/config/plans";
import type { FaqItem } from "@/lib/faqs";
import { featurePhrase, formatList, getFeatureFaqs } from "./directory";
import {
	type Competitor,
	ELMO_FEATURES,
	type ExplainerBlock,
	elmoDeclines,
	type FeatureKey,
	getFeatureLabel,
	getFeatureSearchTerm,
} from "./types";

interface ElmoFeaturePage {
	href: string;
	linkText: string;
	pitch: string;
}

const PAGES = {
	chatgpt: {
		href: "/features/chatgpt-visibility-tracker",
		linkText: "ChatGPT visibility tracker",
		pitch:
			"Elmo runs your prompts through ChatGPT on a schedule and shows whether it mentions your brand, how it describes you, and which sources it cites.",
	},
	aiOverviews: {
		href: "/features/ai-overview-tracker",
		linkText: "AI Overview tracker",
		pitch:
			"Elmo tracks whether Google's AI Overviews and AI Mode mention your brand and which pages they cite, prompt by prompt.",
	},
	engines: {
		href: "/features/multi-engine-tracking",
		linkText: "multi-engine AI tracking",
		pitch:
			"Elmo tracks your brand across ChatGPT, Google AI Overviews and AI Mode, Gemini, Claude, and more, in one dashboard.",
	},
	citations: {
		href: "/features/citation-tracking",
		linkText: "AI citation tracking",
		pitch:
			"Elmo records which domains and pages AI engines cite for your prompts, including your own, and tracks them over time.",
	},
	sentiment: {
		href: "/features/sentiment-analysis",
		linkText: "AI brand sentiment tracking",
		pitch:
			"Elmo reads every answer that names you for praise or criticism and scores it, with the passages behind each score.",
	},
	visibility: {
		href: "/features/ai-visibility-tracking",
		linkText: "AI visibility tracking",
		pitch:
			"Elmo measures how often AI answers mention your brand, per prompt and per engine, with trends over time against every competitor.",
	},
	fanOut: {
		href: "/features/query-fan-out",
		linkText: "query fan-out tracking",
		pitch:
			"Elmo shows the web searches AI engines run behind each answer, and the words they add to or drop from your prompts.",
	},
	shareOfVoice: {
		href: "/features/share-of-voice",
		linkText: "AI share of voice",
		pitch: "Elmo ranks your share of AI mentions against every tracked competitor, per engine and over time.",
	},
	recommendations: {
		href: "/features/aeo-recommendations",
		linkText: "AEO recommendations",
		pitch:
			"Elmo suggests content to create, pages to refresh, and sources to pitch, generated from your own visibility and citation data.",
	},
	reporting: {
		href: "/features/ai-visibility-reporting",
		linkText: "AI visibility reporting",
		pitch:
			"Elmo gives you an overview dashboard, branded chart exports, and printable share-of-voice reports for clients.",
	},
	api: {
		href: "/features/api-and-mcp",
		linkText: "AI visibility API and MCP server",
		pitch:
			"Elmo exposes its tracking data through a REST API, TypeScript and Python SDKs, and an MCP server for AI assistants.",
	},
	prompts: {
		href: "/features/prompt-tracking",
		linkText: "AI prompt tracking",
		pitch:
			"Elmo suggests the prompts buyers ask AI from your website, then tracks every answer so you can search and inspect it.",
	},
} satisfies Record<string, ElmoFeaturePage>;

const ALL_FEATURES: ElmoFeaturePage = {
	href: "/features",
	linkText: "features",
	pitch: "Elmo tracks how AI engines mention, cite, and describe your brand, open source and free to self-host.",
};

const FEATURE_PAGE: Partial<Record<FeatureKey, ElmoFeaturePage>> = {
	chatgpt: PAGES.chatgpt,
	googleAiOverviews: PAGES.aiOverviews,
	googleAiMode: PAGES.aiOverviews,
	multiLlmTracking: PAGES.engines,
	perplexity: PAGES.engines,
	copilot: PAGES.engines,
	gemini: PAGES.engines,
	bingAi: PAGES.engines,
	claude: PAGES.engines,
	grok: PAGES.engines,
	deepseek: PAGES.engines,
	metaAi: PAGES.engines,
	anyModel: PAGES.engines,
	uiCapture: PAGES.engines,
	byoKeys: PAGES.engines,
	geographicTracking: PAGES.engines,
	multiLanguage: PAGES.engines,
	citationAnalytics: PAGES.citations,
	sentimentAnalysis: PAGES.sentiment,
	visibilityScore: PAGES.visibility,
	brandMentionTracking: PAGES.visibility,
	queryFanOut: PAGES.fanOut,
	competitorBenchmarking: PAGES.shareOfVoice,
	actionRecommendations: PAGES.recommendations,
	contentGapAnalysis: PAGES.recommendations,
	emailAlerts: PAGES.reporting,
	whiteLabelAgency: PAGES.reporting,
	biConnectors: PAGES.reporting,
	dataExportApi: PAGES.api,
	typescriptSdk: PAGES.api,
	pythonSdk: PAGES.api,
	mcpServer: PAGES.api,
	keywordResearch: PAGES.prompts,
};

const ENGINE_MODEL: Partial<Record<FeatureKey, string>> = {
	chatgpt: "chatgpt",
	googleAiOverviews: "google-ai-overview",
	googleAiMode: "google-ai-mode",
	gemini: "gemini",
	bingAi: "bing-ai-mode",
	claude: "claude",
	grok: "grok",
	deepseek: "deepseek",
	metaAi: "meta",
	perplexity: "perplexity",
};

function planCovers(plan: PlanDefinition, key: FeatureKey): boolean {
	if (key === "multiLlmTracking") return plan.platformPicks > 1;
	const model = ENGINE_MODEL[key];
	if (!model) return true;
	return plan.platformMenu.includes(model) || (sellsPremium(plan) && PREMIUM_MODELS.includes(model));
}

/** The cheapest Elmo Cloud plan that includes the feature, so an engine page never quotes a plan without that engine. */
function elmoStartingPlan(key: FeatureKey): PlanDefinition {
	const plans = PLAN_KEYS.map((planKey) => PLANS[planKey]).sort((a, b) => a.monthlyPriceUsd - b.monthlyPriceUsd);
	return plans.find((plan) => planCovers(plan, key)) ?? plans[0];
}

export interface ElmoFeatureCard {
	heading: string;
	pitch: string;
	monthlyPriceUsd: number;
	priceNote?: string;
	link: { href: string; text: string };
}

export function getElmoFeatureCard(key: FeatureKey): ElmoFeatureCard {
	const page = FEATURE_PAGE[key] ?? ALL_FEATURES;
	const link = { href: page.href, text: page.linkText };
	const monthlyPriceUsd = elmoStartingPlan(key).monthlyPriceUsd;
	if (ELMO_FEATURES[key]) {
		const priceNote =
			key === "googleAiOverviews"
				? "Because it is open source, you can read the code to see exactly how it works."
				: undefined;
		const pitch =
			key === "perplexity"
				? `${page.pitch} To see how the ChatGPT side of the market compares, read our [ChatGPT rank trackers comparison](/ai-visibility-tools/features/chatgpt).`
				: page.pitch;
		return { heading: "Elmo Does This Too", pitch, monthlyPriceUsd, priceNote, link };
	}
	const pitch = elmoDeclines(key)
		? `Elmo leaves ${getFeatureLabel(key)} out on purpose, since its terms don't permit collecting answers, and tracks ChatGPT, Google AI Overviews, Gemini, Claude, and more instead.`
		: `Elmo doesn't offer ${featurePhrase(key)}, but it tracks how AI engines mention, cite, and describe your brand.`;
	return { heading: "Looking for an Open-Source Option?", pitch, monthlyPriceUsd, link };
}

export function getFeatureListHeading(key: FeatureKey, toolCount: number): string {
	const term = getFeatureSearchTerm(key);
	if (!term) return `AI Visibility Tools with ${getFeatureLabel(key)}`;
	return toolCount <= 25 ? `${toolCount} Best ${term} (2026)` : `${term} Compared: ${toolCount} Tools (2026)`;
}

export interface TopPick {
	name: string;
	price: string;
	fit: string;
	competitor?: Competitor;
}

const TOP_PICKS = 10;

function startingPriceLabel(c: Competitor): string {
	if (c.pricing?.startingPrice) return c.pricing.startingPrice;
	if (c.pricing?.hasFree) return "Free plan";
	if (c.pricing?.hasEnterprise) return "Custom";
	return "Not listed";
}

/** `tools` arrives sorted by popularity. */
export function getTopPicks(key: FeatureKey, tools: Competitor[]): TopPick[] {
	const elmo: TopPick[] = ELMO_FEATURES[key]
		? [
				{
					name: "Elmo",
					price: `$${elmoStartingPlan(key).monthlyPriceUsd}/mo, or free to self-host`,
					fit: "Open-source AI visibility tracking you can self-host or run on Elmo Cloud",
				},
			]
		: [];
	const rest = tools.slice(0, TOP_PICKS - elmo.length).map((c) => ({
		name: c.name,
		price: startingPriceLabel(c),
		fit: c.tagline,
		competitor: c,
	}));
	return [...elmo, ...rest];
}

export function headingId(heading: string): string {
	return heading
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
}

export interface FeaturePageCopy {
	heading: string;
	metaTitle?: string;
	metaDescription?: string;
	summary?: { heading: string; blocks: ExplainerBlock[] };
	lead?: string;
	introSections?: { heading: string; blocks: ExplainerBlock[] }[];
	topPicksHeading: string;
	afterTopPicksSections?: { heading: string; blocks: ExplainerBlock[] }[];
	toolListHeading: string;
	ctaFollowUp?: string;
}

function aiOverviewsPageCopy(tools: Competitor[]): FeaturePageCopy {
	const key: FeatureKey = "googleAiOverviews";
	const count = tools.length;
	const elmoPrice = elmoStartingPlan(key).monthlyPriceUsd;
	const picks = getTopPicks(key, tools).length;
	const topPicksHeading = `Best Google AI Overviews Tracking Tools (Top ${picks})`;
	const toolListHeading = `All ${count} Tools with AI Overviews Tracking`;
	return {
		heading: `Google AI Overviews Tracking Tools Compared: ${count} Software Picks (2026)`,
		metaTitle: `AI Overviews Tracking Software: ${count} Tools Compared (2026)`,
		metaDescription: `${count} AI Overviews tracking software tools compared on price, AI Mode support, and competitor tracking, plus Elmo, the open-source option you can self-host free.`,
		summary: {
			heading: "Summary of the Article",
			blocks: [
				`If you're looking for AI Overviews tracking software, ${count} of the AI visibility tools we track can monitor the AI Overviews shown above Google search results, including ${formatList(tools.map((t) => t.name))}. Pick on five things: engine coverage, whether the tool also tracks Google AI Mode, competitor benchmarking, price, and self-hosting. Prices run from $9/mo to over $1,500/mo, and Elmo is the open-source option: free to self-host, or Elmo Cloud from $${elmoPrice}/mo.`,
				[
					`Best for self-hosting: [Elmo](/features/ai-overview-tracker) - open source, tracks AI Overviews and AI Mode mentions and citations, free to self-host or $${elmoPrice}/mo on Elmo Cloud.`,
					"Best for enterprise AI marketing suites: [Profound](/ai-visibility-tools/elmo-vs-profound) - custom pricing, with prompt volumes and agents.",
					"Best mid-range tracker: [Peec AI](/ai-visibility-tools/elmo-vs-peec-ai) - from $95/mo, with actions and a Data Studio connector.",
					"Best budget option: [OtterlyAI](/ai-visibility-tools/elmo-vs-otterly-ai) - from $29/mo on engines you pick from 12.",
				],
				`If you want the AI Overviews tracking software comparison right away, jump to the [top ${picks} picks](#${headingId(topPicksHeading)}) or the full list of [all ${count} tools with AI Overviews tracking](#${headingId(toolListHeading)}).`,
			],
		},
		topPicksHeading,
		toolListHeading,
	};
}

function perplexityPageCopy(tools: Competitor[]): FeaturePageCopy {
	const key: FeatureKey = "perplexity";
	const count = tools.length;
	return {
		heading: "Best Perplexity Visibility Trackers & Rank Tracking Tools (2026)",
		metaTitle: "Best Perplexity Visibility Trackers & Rank Trackers (2026)",
		metaDescription: `The best perplexity rank tracker software, compared: ${count} AI visibility tools with Perplexity tracking, with prices and free options, including Elmo, the open-source tracker you can self-host for free.`,
		lead: `The best perplexity rank tracker software runs your tracked prompts on [Perplexity](https://www.perplexity.ai/) on a schedule, then shows where your brand appears in the answers, which sources get cited, and what has changed since last week. We compared ${count} AI visibility tools with Perplexity tracking, including ${formatList(tools.map((t) => t.name))}. Elmo includes it too, as an open-source tool you can self-host for free. If you want to filter by other engines or features, start from the [AI visibility tools directory](/ai-visibility-tools).`,
		introSections: [
			{
				heading: "Perplexity Rank Tracking Software: What It Does",
				blocks: [
					"Perplexity rank tracking software re-runs your prompts in Perplexity on a schedule and records the result. Most tools log whether your brand is mentioned, which pages Perplexity cites, whether the wording is positive or negative, and where your brand sits in the answer. That last part is what 'perplexity AI position tracking' means: your position inside the AI answer, not a classic blue-link rank.",
				],
			},
			{
				heading: "Tools to Monitor Visibility in Perplexity",
				blocks: [
					`Tools to monitor visibility in Perplexity come in three forms. Dedicated AI visibility platforms such as Profound, Peec AI, and OtterlyAI track Perplexity alongside ChatGPT and Gemini. Traditional SEO suites such as Semrush, Ahrefs, and Nightwatch add Perplexity tracking to their rank trackers. And data providers such as DataForSEO expose Perplexity tracking through an API instead of a dashboard. All ${count} tools below track Perplexity; they differ on which other engines they cover, what they charge, and what they let you export.`,
					"If you want a free perplexity rank tracker, Elmo is free to self-host, and several tools on this list carry free tiers, including Promptwatch, Waikay, Knowatoa, and BrandPeek. Starting prices below are the vendors' own listed prices and change often, so check each vendor's site for current pricing.",
				],
			},
		],
		topPicksHeading: `Top ${getTopPicks(key, tools).length} Perplexity Rank Trackers`,
		toolListHeading: "Tools That Offer This Feature",
		ctaFollowUp:
			"Once you can see where you stand, the [how to appear in Perplexity guide](/ai-search/perplexity) covers what to change, and our [best AI visibility tools compared](/blog/best-ai-visibility-tools) roundup widens the shortlist beyond Perplexity.",
	};
}

const LINKED_PLATFORMS = new Set(["Profound", "Peec AI"]);

function multiLlmPageCopy(tools: Competitor[]): FeaturePageCopy {
	const key: FeatureKey = "multiLlmTracking";
	const count = tools.length;
	const elmoPrice = elmoStartingPlan(key).monthlyPriceUsd;
	const picks = getTopPicks(key, tools);
	const leaders = formatList(
		tools.map((t) => t.name),
		5,
		false,
	);
	const platformRows = picks.map((pick) => {
		if (!pick.competitor) {
			return [pick.name, pick.price, "Open-source tracking you can self-host or run on Elmo Cloud"];
		}
		const name = LINKED_PLATFORMS.has(pick.name) ? `[${pick.name}](${pick.competitor.url})` : pick.name;
		return [name, pick.price, pick.fit];
	});
	return {
		heading: `Best LLM Tracking Tools (2026): ${count} Visibility Trackers Compared`,
		metaTitle: `Best LLM Tracking Tools & Visibility Trackers: ${count} Compared (2026)`,
		metaDescription: `${count} of the best LLM tracking tools compared on engine coverage, pricing, and accuracy, including Elmo, the open-source option you can self-host.`,
		lead: `The best LLM tracking tools are ${leaders}, with Elmo first if you want an open-source option you can self-host free or run on Elmo Cloud from $${elmoPrice}/mo. All ${count} tools compared on this page offer multi-LLM tracking, so you can watch how ChatGPT, Claude, Gemini, Perplexity, and other engines describe your brand. Below you'll find a Top ${picks.length} shortlist, a comparison of the leading platforms, notes on LLMO tools, enterprise tracking, and how accurate LLM tracking really is, followed by the full ${count}-tool directory.`,
		topPicksHeading: `Top ${picks.length} LLM Tracking Tools, Compared`,
		afterTopPicksSections: [
			{
				heading: "LLMO Tools: How They Differ",
				blocks: [
					"LLMO stands for large language model optimization: getting your brand mentioned, cited, and described accurately in answers from ChatGPT, Gemini, Claude, and other LLMs. If that term brought you here, the tools on this page are LLMO tools in practice, and [what is LLMO](/glossary/llmo) explains the term in more depth.",
					"What separates them is how they measure. Promptwatch collects answers from the live consumer apps rather than the API. Qwairy distinguishes API from UI results per engine, so you can see both sides. Sellm takes repeated samples of the same prompts and pairs the tracking with SEO and AI SEO scores. Pick the method that matches how your customers actually meet AI answers.",
				],
			},
			{
				heading: "Compare LLM Tracking Platforms",
				blocks: [
					"Short on time? This is the same comparison as the table above, focused on what buyers weigh first: starting price and fit.",
					{ columns: ["Platform", "Starting Price", "Best For"], rows: platformRows },
					"Prices are each platform's published starting price. For a deeper checklist before you commit, see [how to choose an AI visibility tool](/blog/how-to-choose-an-ai-visibility-tool).",
				],
			},
			{
				heading: "Enterprise LLM Visibility Tracking",
				blocks: [
					"Enterprise buyers need three things most self-serve tools price out of reach: custom contracts, managed service, and data access. On this list, Profound, Brandlight, and Bluefish quote custom pricing and add managed or agency-style modules. For data access, DataForSEO AEO sells AI search tracking endpoints pay-as-you-go with no subscription, and Elmo exposes an API, SDK, and MCP server. If your security or budget rules favor running software yourself, Elmo's open-source, self-hosted deployment avoids vendor lock-in entirely. For a fuller treatment, see [enterprise AI visibility platforms](/aeo-for/enterprise).",
				],
			},
			{
				heading: "How Accurate Is LLM Tracking?",
				blocks: [
					"No two tools will give your brand the same score, because they measure differently. These differences come from how specific tools on this page describe their own methods:",
					[
						"**Where the answers come from.** Promptwatch collects answers from the live consumer apps. Qwairy distinguishes API from UI results per engine, because an API answer and a UI answer for the same prompt can differ. Ask each vendor you consider which side it measures.",
						"**How often it samples.** AI answers change run to run. Sellm takes repeated samples of the same prompts, which smooths out single-run noise. A tool that asks once is showing you one answer, not a trend.",
						"**What it counts.** Some tools count mentions, some count citations, and some track whether an answer is factually wrong about you. GEO Metrics, for example, monitors inaccurate answers explicitly.",
					],
					"When you compare tools, ask each vendor which engines it queries, through the API or the live apps, how many samples per prompt, and what its score actually counts.",
				],
			},
		],
		toolListHeading: `All ${count} LLM Visibility Tracking Tools`,
	};
}

function sentimentPageCopy(tools: Competitor[]): FeaturePageCopy {
	const key: FeatureKey = "sentimentAnalysis";
	const count = tools.length;
	const elmoPrice = elmoStartingPlan(key).monthlyPriceUsd;
	const startingPrice = (name: string) => {
		const price = tools.find((t) => t.name === name)?.pricing?.startingPrice;
		if (!price) throw new Error(`No starting price for ${name}`);
		return price;
	};
	return {
		heading: `LLM Brand Sentiment Monitoring: ${count} AI Visibility Tools Compared (2026)`,
		metaDescription: `${count} AI visibility tools with LLM brand sentiment monitoring, compared on scoring detail, real-time tracking, engine coverage, and pricing, including Elmo, the open-source option.`,
		summary: {
			heading: "Summary of the Article",
			blocks: [
				"LLM brand sentiment monitoring means tracking how AI answers like ChatGPT, Claude, and Google AI Overviews talk about your brand, and whether those mentions are positive or negative. Most AI visibility tools score each answer that names you. The differences are in the scoring detail, engine coverage, and price.",
				[
					`Best for open-source, self-hosted tracking: [Elmo](/features/sentiment-analysis) - scores every answer that names you and shows the passages behind each score; Elmo Cloud from $${elmoPrice}/mo, or free to self-host.`,
					"Best for enterprise AI marketing suites: [Profound](https://www.tryprofound.com/) - answer engine tracking with prompt volumes and agents; custom pricing.",
					`Best for actions and reporting: [Peec AI](https://peec.ai/) - Berlin-based tracker with actions, an agent, and a Data Studio connector; from ${startingPrice("Peec AI")}.`,
					`Best for budget self-serve tracking: [OtterlyAI](https://otterly.ai/) - credit-based monitoring on engines you pick from 12; from ${startingPrice("OtterlyAI")}.`,
				],
			],
		},
		lead: `${count} of the AI visibility tools we track offer sentiment analysis, including ${formatList(tools.map((t) => t.name))}. LLM brand sentiment monitoring is what they all share: running prompts across AI engines, spotting the answers that name your brand, and scoring how each one talks about you. Elmo includes it too, as an open-source tool you can self-host for free.`,
		introSections: [
			{
				heading: "AI Brand Sentiment Analysis Tools: How They Compare",
				blocks: [
					"Sentiment analysis in these tools is not one thing. It differs in three ways, based on what each entry on this page describes.",
					[
						"Scoring detail: some tools give a single score per answer, while others show the specific passages behind the score. Elmo scores every answer that names your brand and shows those passages, so you can see what drove a positive or negative reading.",
						"Coverage: some tools track sentiment across a broad set of engines. Others concentrate on a few, like [Rankscale](https://rankscale.ai/) with seventeen engines or [Knowatoa](https://knowatoa.com/) with eight.",
						"Framing: tools like [Gumshoe](https://www.gumshoe.ai/) fold sentiment into persona-based audits, while [Genrank](https://genrank.io/) pairs ChatGPT tracking with off-site sentiment.",
					],
				],
			},
			{
				heading: "Real-Time AI Brand Sentiment Tracking",
				blocks: [
					"Real-time AI brand sentiment tracking means you see sentiment shifts in AI answers as they happen, rather than in a monthly report. In practice, freshness comes down to two things: how often a tool re-runs its prompts, and whether it alerts you when sentiment moves.",
					"Mention tracking and sentiment analysis go together here. A tool first finds the AI answers that mention your brand, then scores how each mention reads. Among the tools compared on this page, [Promptwatch](https://promptwatch.com/) collects answers from the live consumer apps, and several others include [email alerts](/ai-visibility-tools/features/email-alerts) for fast-moving changes. Elmo scores each new answer that names you, with the passages behind every score; see Elmo's [AI brand sentiment tracking](/features/sentiment-analysis) for how that works in detail.",
				],
			},
			{
				heading: "AI Search Sentiment: What It Is",
				blocks: [
					'AI search sentiment is the tone AI engines use when they talk about your brand. If ChatGPT calls your product "reliable" and Perplexity lists known complaints, those are two different sentiment readings, and both shape what buyers believe before they ever reach your site. For a plain definition of [what AI brand sentiment is](/glossary/ai-brand-sentiment), see the glossary, or read [how AI sentiment analysis works](/blog/ai-brand-sentiment) step by step. If your need is broader than sentiment, the guide to the [best AI brand monitoring tools](/blog/best-ai-brand-monitoring-tools) covers the wider tool landscape.',
				],
			},
		],
		topPicksHeading: `Top ${getTopPicks(key, tools).length} LLM Brand Sentiment Monitoring Tools`,
		toolListHeading: "Tools That Offer This Feature",
	};
}

export function getFeaturePageCopy(key: FeatureKey, tools: Competitor[]): FeaturePageCopy {
	if (key === "googleAiOverviews") return aiOverviewsPageCopy(tools);
	if (key === "perplexity") return perplexityPageCopy(tools);
	if (key === "multiLlmTracking") return multiLlmPageCopy(tools);
	if (key === "sentimentAnalysis") return sentimentPageCopy(tools);
	return {
		heading: getFeatureListHeading(key, tools.length),
		topPicksHeading: `Top ${getTopPicks(key, tools).length} Picks`,
		toolListHeading: "Tools That Offer This Feature",
	};
}

function sentimentPageFaqs(tools: Competitor[]): FaqItem[] {
	const [which, what, ...rest] = getFeatureFaqs("sentimentAnalysis", tools);
	const elmoPrice = elmoStartingPlan("sentimentAnalysis").monthlyPriceUsd;
	const leaders = 5;
	return [
		which,
		{
			...what,
			answer: `${what.answer} The tools on this page score each AI answer that mentions your brand as positive, negative, or neutral.`,
		},
		{
			question: "How do I monitor LLM brand sentiment?",
			answer: `Pick a tool that runs your prompts across the AI engines you care about, scores every answer that names your brand, and shows the wording behind each score. Elmo does this as an open-source tool you can self-host for free or run on Elmo Cloud from $${elmoPrice}/mo; Profound, Peec AI, and AirOps are the leading paid options on this page.`,
		},
		{
			question: "Which AI visibility tool measures sentiment?",
			answer: `${formatList(
				tools.map((t) => t.name),
				leaders,
				false,
			)} all measure sentiment, plus ${tools.length - leaders} more listed on this page. Elmo measures it too, and shows the passages behind each score so you can check the reading yourself.`,
		},
		...rest,
	];
}

export function getFeaturePageFaqs(key: FeatureKey, tools: Competitor[]): FaqItem[] {
	if (key === "sentimentAnalysis") return sentimentPageFaqs(tools);
	const faqs = getFeatureFaqs(key, tools);
	if (key !== "multiLlmTracking") return faqs;
	const [first, ...rest] = faqs;
	const answer = `${formatList(
		tools.map((t) => t.name),
		5,
	)} all offer ${featurePhrase(key)}. If you are shopping for the best LLM tracking tools, the Top ${getTopPicks(key, tools).length} table above is the shortlist to start from, and the full feature matrix on this page shows how each one compares.`;
	return [{ ...first, answer }, ...rest];
}
