import type { FaqItem } from "@/lib/faqs";
import { competitorReviews } from "./reviews";

export interface PricingPlan {
	name: string;
	price: string;
	billedAnnually?: string;
	includes: string;
	/** Monthly list price and the AI answers it buys, only where the vendor's own numbers let you work it out. */
	answers?: { monthlyUsd: number; perMonth: number };
}

export interface PreviousPricing {
	note: string;
	plans: PricingPlan[];
}

export interface CompetitorPricing {
	verified: string;
	summary: string;
	plans: PricingPlan[];
	previous?: PreviousPricing;
	extraCosts?: { title: string; detail: string }[];
	costPerAnswer?: string;
}

export interface ProfileSection {
	title: string;
	paragraphs: string[];
	table?: { columns: string[]; rows: string[][]; caption?: string };
	links?: { text: string; href: string }[];
}

export interface AlternativesContent {
	title?: string;
	description?: string;
	sections?: ProfileSection[];
	faqs?: FaqItem[];
}

export interface GlanceFact {
	value: string;
	detail?: string;
}

export interface CompetitorReview {
	verified: string;
	glance: {
		startingPrice: GlanceFact;
		engines: GlanceFact;
		sampling: GlanceFact;
		api: GlanceFact;
		openSource: GlanceFact;
	};
	verdict: string;
	bestFor: string;
	engines: string;
	collection: string;
	features: { name: string; detail: string }[];
	pros: string[];
	cons: string[];
	pickIf: string[];
	lookElsewhereIf: string[];
	migration: string[];
	elmoComparison: { label: string; competitor: string; elmo: string }[];
	reviewFaqs: FaqItem[];
	pricingFaqs: FaqItem[];
}

export interface CompetitorProfile {
	pricing?: CompetitorPricing;
	alternatives?: AlternativesContent;
	review?: CompetitorReview;
}

const VERIFIED = "2026-12-07";

export const competitorProfiles: Record<string, CompetitorProfile> = {
	profound: {
		pricing: {
			verified: VERIFIED,
			summary:
				"Profound publishes no paid prices. It retired its Starter and Growth plans in September 2026 and now sells a single custom-quoted Enterprise plan through sales.",
			plans: [
				{
					name: "Enterprise",
					price: "Custom quote",
					includes:
						"Custom prompt volume, up to 10 answer engines, daily runs, all-time history, CSV and JSON exports, API, unlimited seats, SSO/SAML, and custom languages and regions.",
				},
			],
			extraCosts: [
				{
					title: "Contract-Set Limits",
					detail: "Prompts, engines, regions, and languages are set by your contract and changed through Profound.",
				},
				{
					title: "Separate AI Credits",
					detail:
						"The AI Marketer and agent runs draw on a credit allotment, and usage past it either bills as overage or pauses, depending on how the account is set up.",
				},
				{
					title: "No Self-Serve Plans",
					detail:
						"The Starter and Growth plans are no longer sold to new customers, and the pricing page no longer lists a free trial.",
				},
			],
			costPerAnswer: "Not derivable, since Enterprise prices and prompt volumes are private.",
		},
		alternatives: {
			title: "Profound Alternatives: Self-Serve & Open-Source Options (2026) · Elmo",
			description:
				"The best Profound alternatives for AI visibility tracking, with Profound's current pricing, strengths and limits, a migration guide, and Elmo: open source, self-serve from $29/mo.",
			faqs: [
				{
					question: "What is the best open-source alternative to Profound?",
					answer:
						"Elmo. It is MIT-licensed, tracks ChatGPT, Google AI Mode and AI Overviews, Perplexity, Gemini, Bing AI Mode, Claude, and more, and you can self-host it for free or use Elmo Cloud from $29/mo with no sales call.",
				},
			],
			sections: [
				{
					title: "Moving off Profound",
					paragraphs: [
						"Most teams that look for a Profound alternative want the same core numbers (visibility, share of voice, citations) without an enterprise contract. The sections below cover Profound's current pricing, what it includes, and how to bring your prompts across to Elmo.",
					],
					links: [
						{ text: "Elmo for Profound Users", href: "/aeo-for/profound-users" },
						{ text: "Elmo Pricing", href: "/pricing" },
					],
				},
			],
		},
	},
	"peec-ai": {
		pricing: {
			verified: VERIFIED,
			summary:
				"Peec AI sells self-serve plans from $95/mo, priced by prompts and capped at three active models per plan, with Enterprise on an annual contract.",
			plans: [
				{
					name: "Starter",
					price: "$95/mo",
					includes:
						"50 prompts, 3 models, daily runs, 4,500 AI answers a month, 1 country, 1 project, unlimited users.",
					answers: { monthlyUsd: 95, perMonth: 4500 },
				},
				{
					name: "Pro",
					price: "$245/mo",
					includes: "150 prompts, 3 models, daily runs, 13,500 answers a month, 3 countries, 2 projects, API.",
					answers: { monthlyUsd: 245, perMonth: 13500 },
				},
				{
					name: "Advanced",
					price: "$495/mo",
					includes:
						"350 prompts, 3 models, daily runs, 31,500 answers a month, 3 countries, 5 projects, API, Looker Studio connector.",
					answers: { monthlyUsd: 495, perMonth: 31500 },
				},
				{
					name: "Enterprise",
					price: "Custom, annual",
					includes:
						"Unlimited prompts and projects, every model including API-collected ones such as Claude, Grok, and DeepSeek, daily or weekly runs, SSO.",
				},
			],
			extraCosts: [
				{
					title: "Three-Model Menu",
					detail:
						"Self-serve plans pick their three models from ChatGPT, Perplexity, Google AI Overviews, AI Mode, Gemini, Bing AI Mode, Meta AI, Naver AI Briefing, and ERNIE.",
				},
				{
					title: "Paid Extra Models",
					detail: "Each extra model costs $30/mo on Starter, $70/mo on Pro, and $140/mo on Advanced.",
				},
				{
					title: "Enterprise-Only API Models",
					detail: "API-collected models such as Claude, Grok, DeepSeek, and Mistral are Enterprise-only.",
				},
				{ title: "Annual Discount", detail: "Annual billing is 15% off." },
			],
			costPerAnswer:
				"About $0.016 to $0.021 per AI answer on monthly billing, from the answer allowances Peec publishes.",
		},
		alternatives: {
			title: "Peec AI Alternatives: Cheaper & Open-Source Options (2026) · Elmo",
			description:
				"The best Peec AI alternatives for AI search tracking, with Peec's current pricing and model add-ons, its strengths and limits, a migration guide, and Elmo, the open-source option.",
		},
	},
	"otterly-ai": {
		pricing: {
			verified: VERIFIED,
			summary:
				"OtterlyAI starts at €29/mo. Plans are sold in credits, where one credit is one prompt checked once on one engine, and each plan is sized for four engines.",
			plans: [
				{
					name: "Lite",
					price: "€29/mo",
					includes: "2,000 credits a month (16 prompts daily on 4 engines), 1 workspace, 3 recommendations a week.",
				},
				{
					name: "Standard",
					price: "€189/mo",
					includes:
						"15,000 credits (120 prompts daily on 4 engines), unlimited workspaces, Looker Studio connector, 2,000 API and 2,000 MCP requests a month.",
				},
				{
					name: "Premium",
					price: "€489/mo",
					includes:
						"50,000 credits (403 prompts daily on 4 engines), daily or weekly tracking, 5,000 API and 5,000 MCP requests a month, personal onboarding.",
				},
				{
					name: "Enterprise",
					price: "Custom",
					includes: "From 1,000 prompts, unlimited credits and engines, SSO, dedicated customer success manager.",
				},
			],
			extraCosts: [
				{
					title: "Shared Credits",
					detail:
						"Credits are shared across engines, so tracking more than four engines covers fewer prompts, and each Claude answer costs three credits.",
				},
				{
					title: "Extra Credits",
					detail:
						"Extra credits are €65/mo per 5,000 on Standard and €99/mo per 10,000 on Premium; Lite cannot add credits.",
				},
				{ title: "Annual Discount", detail: "Annual billing is 15% off." },
				{
					title: "Currency",
					detail:
						"The pricing page shows prices in euros, while its page metadata lists the same figures in US dollars.",
				},
			],
			costPerAnswer:
				"About €0.015 per answer on Lite, €0.013 on Standard, and €0.010 on Premium, at one credit per answer (Claude answers use three).",
		},
		alternatives: {
			title: "OtterlyAI Alternatives: More Engines, Same Budget (2026) · Elmo",
			description:
				"The best OtterlyAI alternatives for AI search monitoring, with Otterly's current credit pricing, its strengths and limits, a migration guide, and Elmo, the open-source option from $29/mo.",
		},
	},
	athenahq: {
		pricing: {
			verified: VERIFIED,
			summary:
				"AthenaHQ meters usage in credits, where one credit is one AI response, with a free tier and a $295/mo self-serve plan.",
			plans: [
				{
					name: "Essential",
					price: "Free",
					includes: "300 credits, unlimited users, 5 engines: ChatGPT, Perplexity, AI Overviews, Gemini, Copilot.",
				},
				{
					name: "Starter",
					price: "$295/mo",
					includes:
						"3,600 credits a month, unlimited prompts and seats, 11 engines including AI Mode, Claude, and Grok.",
					answers: { monthlyUsd: 295, perMonth: 3600 },
				},
				{ name: "Enterprise", price: "Custom", includes: "SSO, audit logs, multiple regions and languages, API." },
			],
			extraCosts: [
				{
					title: "Paid API and Credits",
					detail: "API access and extra credits are paid add-ons on Starter, priced on request.",
				},
			],
			costPerAnswer: "About $0.082 per AI response on Starter ($295 for 3,600 credits).",
		},
	},
	"ahrefs-brand-radar": {
		pricing: {
			verified: VERIFIED,
			summary:
				"Brand Radar is part of Ahrefs. Paid Ahrefs plans include a small number of custom-prompt checks, and more come in add-on packs.",
			plans: [
				{
					name: "Included With Ahrefs Lite ($129/mo)",
					price: "Included",
					includes: "150 custom-prompt checks a month, about 5 prompts on daily refresh.",
				},
				{ name: "Included With Ahrefs Standard ($249/mo)", price: "Included", includes: "300 checks a month." },
				{ name: "Included With Ahrefs Advanced ($449/mo)", price: "Included", includes: "600 checks a month." },
				{
					name: "Custom-Prompt Packs",
					price: "$50, $100, or $250/mo",
					includes: "2,500, 7,000, or 25,000 checks, then $0.010 to $0.020 per extra check.",
				},
			],
			extraCosts: [
				{
					title: "Checks Multiply per Engine",
					detail: "A check is one prompt on one model in one location, so tracking more engines multiplies usage.",
				},
				{
					title: "Separate AI Visibility Index",
					detail:
						"The AI Visibility Index, Ahrefs' database of pre-collected AI answers, is priced separately: from $199/mo, or $699/mo for all models.",
				},
			],
		},
	},
	airops: {
		pricing: {
			verified: VERIFIED,
			summary: "AirOps prices by task volume and does not publish plan prices.",
			plans: [
				{
					name: "Pro",
					price: "Not published",
					includes:
						"100,000 tasks a month, insights across 10+ answer engines, 1 brand kit, 5 knowledge bases, unlimited seats.",
				},
				{
					name: "Enterprise",
					price: "Custom",
					includes:
						"Custom task, prompt, and page limits, unlimited brand kits and knowledge bases, a dedicated account manager.",
				},
			],
		},
	},
	scrunch: {
		pricing: {
			verified: VERIFIED,
			summary:
				"Scrunch publishes one self-serve plan, Core, at $250/mo with a 7-day free trial; everything above it is a custom Enterprise plan. Sitecore acquired Scrunch in June 2026.",
			plans: [
				{
					name: "Core",
					price: "$250/mo",
					includes:
						"15,000 AI responses a month collected daily across 8 engines, 1 brand, 5 seats, 5 competitors, 10 pages optimized and 10 generated a month, MCP.",
					answers: { monthlyUsd: 250, perMonth: 15000 },
				},
				{
					name: "Enterprise",
					price: "Custom",
					includes: "Custom response volume, unlimited brands and seats, API, Looker Studio, SSO, Claude as an add-on.",
				},
			],
			extraCosts: [
				{ title: "Enterprise-Only API", detail: "API keys are Enterprise-only; Core includes data exports and MCP." },
			],
			costPerAnswer: "About $0.017 per AI response on Core ($250 for 15,000).",
		},
	},
	dataforseo: {
		pricing: {
			verified: VERIFIED,
			summary:
				"DataForSEO is pay-as-you-go with no subscription: you top up a balance (minimum $50) and each API call is charged per request.",
			plans: [
				{
					name: "LLM Scraper",
					price: "$0.0012 to $0.004 per page",
					includes: "ChatGPT and Gemini answers scraped from the real interface; price depends on queue speed.",
				},
				{
					name: "Google AI Mode SERP",
					price: "$0.0012 to $0.004 per SERP",
					includes: "AI Mode results; AI Overviews come inside regular Google SERPs from $0.0006.",
				},
				{
					name: "LLM Responses",
					price: "$0.0002 (queued) or $0.0006 (live) per task",
					includes:
						"Direct model calls to ChatGPT, Claude, Gemini, and Perplexity, plus the model provider's own charges.",
				},
				{
					name: "LLM Mentions",
					price: "$0.10 per request + $0.001 per row",
					includes: "Brand and keyword mentions from DataForSEO's own database of AI answers.",
				},
			],
			extraCosts: [
				{ title: "Minimum Top-Up", detail: "$50 minimum top-up and a $1 trial credit." },
				{
					title: "Build-It-Yourself Tracking",
					detail: "You build the tracking: scheduling, parsing, storage, and dashboards are not included.",
				},
			],
		},
		alternatives: {
			title: "DataForSEO Alternatives: Free & Open-Source Options (2026) · Elmo",
			description:
				"The best DataForSEO alternatives for AI search data: LLM scraping APIs compared on coverage, cost, and reliability, plus Elmo, the free open-source tracker that can run on DataForSEO or replace it.",
			sections: [
				{
					title: "DataForSEO Competitors for AI Search Data",
					paragraphs: [
						"If you use DataForSEO to pull ChatGPT, Google AI Mode, or AI Overview answers, the direct competitors are the other LLM scraping APIs. Elmo runs every provider below in production, so the coverage and cost figures come from our own usage. The full breakdown, including reliability by engine, is in our guide to the best LLM scraping APIs.",
					],
					table: {
						columns: ["Provider", "Surfaces Elmo Scrapes", "Cost per Prompt a Month", "Minimum Spend"],
						rows: [
							["Cloro", "ChatGPT, AI Mode, AI Overview, Gemini, Bing AI Mode", "~$1.30", "$30/mo plan"],
							["SearchApi", "ChatGPT, AI Mode, AI Overview, Gemini, Bing AI Mode", "~$1.20", "$40/mo plan"],
							[
								"BrightData",
								"ChatGPT, AI Mode, AI Overview, Gemini",
								"~$0.45",
								"Pay as you go, 5,000 free records a month",
							],
							["Oxylabs", "ChatGPT, AI Mode, AI Overview", "~$0.45", "$30/mo plan"],
							["Olostep", "ChatGPT, AI Mode, AI Overview, Gemini", "~$2.15", "$9/mo plan"],
							[
								"DataForSEO",
								"ChatGPT, AI Mode, AI Overview, Gemini",
								"~$1.20 (~$0.36 in the standard queue)",
								"$50 top-up",
							],
						],
						caption:
							"Cost per prompt assumes five runs a day across ChatGPT and Google AI Mode on each provider's entry plan. Perplexity and the Copilot app now require a sign-in, so no provider scrapes them.",
					},
					links: [{ text: "The Best LLM Scraping APIs, Compared", href: "/blog/best-llm-scraping-apis" }],
				},
				{
					title: "When You Want a Tracker, Not an API",
					paragraphs: [
						"DataForSEO sells raw responses. To turn them into AI visibility tracking you still have to schedule prompts, parse brand mentions and citations, store the history, and build reporting. Elmo is that layer, open source. Self-host it for free and point it at DataForSEO, or at any of the providers above, and you get mention rates, share of voice, citations, and sentiment without writing the pipeline yourself.",
						"If you would rather not run anything, Elmo Cloud includes the scraping, starting at $29/mo.",
					],
					links: [
						{ text: "Elmo Pricing", href: "/pricing" },
						{ text: "Open-Source AI Visibility Tools", href: "/ai-visibility-tools/category/open-source" },
					],
				},
			],
			faqs: [
				{
					question: "What is the best free alternative to DataForSEO for AI search tracking?",
					answer:
						"Elmo is free and open source to self-host. It does the tracking, reporting, and analysis that DataForSEO leaves to you, and it can use DataForSEO, Cloro, SearchApi, BrightData, Oxylabs, or Olostep as its data source, so you only pay your scraping provider.",
				},
				{
					question: "Who are DataForSEO's main competitors for LLM and AI Overview data?",
					answer:
						"For scraped AI answers, the main alternatives are Cloro, SearchApi, BrightData, Oxylabs, and Olostep. They differ most on which surfaces they cover (only Cloro and SearchApi reach Bing AI Mode), price per result, and how often runs fail.",
				},
			],
		},
	},
	promptwatch: {
		pricing: {
			verified: VERIFIED,
			summary:
				"Promptwatch has three self-serve plans from $95/mo, priced by projects and prompts, and custom Enterprise.",
			plans: [
				{
					name: "Essential",
					price: "$95/mo",
					includes: "1 project, 50 prompts, 6,000 responses, daily tracking.",
					answers: { monthlyUsd: 95, perMonth: 6000 },
				},
				{
					name: "Professional",
					price: "$245/mo",
					includes: "2 projects, 150 prompts, 18,000 responses, content writing and refresh.",
					answers: { monthlyUsd: 245, perMonth: 18000 },
				},
				{
					name: "Business",
					price: "$579/mo",
					includes:
						"5 projects, 350 prompts, 42,000 responses, up to hourly tracking, state and city tracking, Shopping Insights.",
					answers: { monthlyUsd: 579, perMonth: 42000 },
				},
				{ name: "Enterprise", price: "Custom", includes: "Custom tracking frequency, SSO, white label." },
			],
			extraCosts: [
				{
					title: "Trials and Demos",
					detail: "Essential and Professional have a free trial; Business starts with a demo or a direct signup.",
				},
			],
			costPerAnswer: "About $0.016 per response on Essential ($95 for 6,000).",
		},
		alternatives: {
			title: "Promptwatch Alternatives: Cheaper & Open-Source Options (2026) · Elmo",
			description:
				"The best Promptwatch alternatives for AI visibility tracking, with current pricing, what you get per plan, and Elmo, the open-source option from free to $29/mo.",
			sections: [
				{
					title: "Promptwatch vs the Alternatives",
					paragraphs: [
						"Promptwatch collects answers from the real AI interfaces rather than model APIs, tracks a long list of engines on every paid plan, and adds content writing from its Professional plan and shopping insights on Business. If you want tracking and content production in one subscription, that bundle is its strength.",
						"The usual reasons to compare alternatives are price and scope. The entry plan is $95/mo for 50 prompts and one project, and much of the higher tiers' value is in content and commerce features that a team focused on measurement may not use. Elmo also captures ChatGPT, Google AI Mode, AI Overviews, Gemini, and Bing AI Mode answers from the real interfaces, starts at $29/mo, and is free to self-host.",
					],
					links: [
						{ text: "Elmo Pricing", href: "/pricing" },
						{ text: "Tools That Capture Real UI Answers", href: "/ai-visibility-tools/features/real-ui-answers" },
					],
				},
			],
			faqs: [
				{
					question: "Is there a cheaper alternative to Promptwatch?",
					answer:
						"Yes. Promptwatch starts at $95/mo for 50 prompts. Elmo Cloud starts at $29/mo, its $99/mo Basic plan runs 50 prompts on four platforms up to four times a day, and self-hosting Elmo is free.",
				},
			],
		},
	},
	nightwatch: {
		pricing: {
			verified: VERIFIED,
			summary:
				"Nightwatch bundles AI tracking into its rank-tracking plans, priced in euros, from €79/mo billed yearly.",
			plans: [
				{
					name: "Starter",
					price: "€79/mo, billed yearly",
					includes: "50 AI prompts, 1,500 AI answers a month, 500 keywords.",
				},
				{
					name: "Professional",
					price: "€159/mo, billed yearly",
					includes: "150 AI prompts, 4,500 AI answers a month, 2,500 keywords.",
				},
				{
					name: "Agency",
					price: "€399/mo, billed yearly",
					includes: "500 AI prompts, 15,000 AI answers a month, 7,500 keywords.",
				},
				{
					name: "Enterprise",
					price: "Custom",
					includes: "Custom AI prompt volume, 20,000+ keywords, Claude tracking, SSO.",
				},
			],
			extraCosts: [
				{
					title: "No Add-Ons",
					detail: "Every plan includes unlimited seats and no add-ons; there is a 14-day trial with no card.",
				},
			],
			costPerAnswer: "About €0.053 per AI answer on Starter (€79 for 1,500), with keyword tracking included.",
		},
		alternatives: {
			title: "Nightwatch Alternatives for AI & LLM Tracking (2026) · Elmo",
			description:
				"Nightwatch alternatives for tracking your brand in ChatGPT, Gemini, Perplexity, and Google AI Overviews, with Nightwatch's current pricing and Elmo, the open-source option.",
			sections: [
				{
					title: "What Nightwatch Is, and When to Look Elsewhere",
					paragraphs: [
						"Nightwatch is an SEO rank tracker that added AI visibility tracking: you get keyword rankings and AI answers from ChatGPT, Gemini, Perplexity, and Google AI Mode and AI Overviews in one tool, with Claude on Enterprise. If you need both and like having one bill, it is a reasonable fit.",
						"Teams look for alternatives when AI answers become the main thing they report on. Nightwatch's AI allowance is sized next to its keyword plans (1,500 AI answers a month on Starter), so tracking more prompts more often means moving up a rank-tracking tier. A dedicated AI visibility tool puts the budget into answers instead.",
					],
					links: [
						{ text: "SEO Platforms With AI Search Tracking", href: "/ai-visibility-tools/category/seo" },
						{ text: "Elmo Pricing", href: "/pricing" },
					],
				},
			],
		},
	},
	"local-falcon": {
		pricing: {
			verified: VERIFIED,
			summary:
				"Local Falcon sells credits, where one credit is one point on a geo-grid scan, from $24.99/mo. AI visibility scans use the same grid.",
			plans: [
				{
					name: "Starter",
					price: "$24.99/mo",
					billedAnnually: "$299.88/yr",
					includes: "7,500 credits a month, unlimited keywords and locations.",
				},
				{ name: "Basic", price: "$49.99/mo", billedAnnually: "$599.88/yr", includes: "15,150 credits a month." },
				{ name: "Pro", price: "$99.99/mo", billedAnnually: "$1,199.88/yr", includes: "31,250 credits a month." },
				{ name: "Premium", price: "$199.99/mo", billedAnnually: "$2,399.88/yr", includes: "63,150 credits a month." },
				{ name: "Enterprise", price: "$499 to $4,999/mo", includes: "Higher credit volumes." },
			],
			extraCosts: [
				{
					title: "Credits per Grid Point",
					detail: "A 5x5 grid scan costs 25 credits, so bigger grids and more platforms use credits fast.",
				},
				{
					title: "Expiring Credits",
					detail: "Monthly credits expire each month; pay-as-you-go credits are $0.05 each and do not expire.",
				},
			],
		},
		alternatives: {
			title: "Local Falcon Alternatives: Free & Open-Source Options (2026) · Elmo",
			description:
				"Local Falcon alternatives for AI visibility tracking, with Local Falcon's credit pricing explained and Elmo, the free open-source option for brands that don't need geo-grids.",
			sections: [
				{
					title: "Local Falcon Alternatives Depend on What You Track",
					paragraphs: [
						"Local Falcon is built for local SEO. It runs geo-grid scans that show how a business ranks point by point across a map, and it applies the same grid to AI answers from ChatGPT, Gemini, Google AI Overviews, and AI Mode, reported as Share of AI Voice (SAIV).",
						"If you run a multi-location business and need that map view, the closest alternatives are other local rank trackers. If what you need is how AI engines describe your brand and its competitors for the questions buyers ask, a dedicated AI visibility tracker fits better, and the alternatives below are the ones to compare. Elmo does not run geo-grids; it tracks prompts across engines, and it is free to self-host.",
					],
					links: [
						{
							text: "AI Visibility Tools With Geographic Tracking",
							href: "/ai-visibility-tools/features/geographic-tracking",
						},
						{ text: "Open-Source AI Visibility Tools", href: "/ai-visibility-tools/category/open-source" },
					],
				},
			],
			faqs: [
				{
					question: "Does Elmo do geo-grid tracking like Local Falcon?",
					answer:
						"No. Elmo tracks how AI engines answer a set of prompts and does not run map-based geo-grid scans. If point-by-point local rankings are what you need, Local Falcon or another local rank tracker is the better fit.",
				},
			],
		},
	},
};

export function getCompetitorProfile(slug: string): CompetitorProfile | undefined {
	const profile = competitorProfiles[slug];
	const review = competitorReviews[slug];
	if (!profile && !review) return undefined;
	return { ...profile, review };
}

export const reviewedSlugs: string[] = Object.keys(competitorReviews).filter(
	(slug) => competitorProfiles[slug]?.pricing,
);
