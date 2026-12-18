import {
	CLOUD_ENTRY_PRICE_USD,
	PLAN_KEYS,
	PLANS,
	type PlanDefinition,
	STANDARD_PLATFORM_MENU,
} from "@workspace/config/plans";
import type { FaqItem } from "@/lib/faqs";
import { newest } from "@/lib/page-dates";
import { getCompetitorBySlug } from "./data";
import type { Competitor, CompetitorPlan } from "./types";

const DAYS_PER_MONTH = 30;

/** Standard answers a plan can store in a month at its limits: prompts × picks × runs a day. */
export function elmoAnswersPerMonth(plan: PlanDefinition): number {
	return plan.maxPrompts * plan.platformPicks * plan.standardRunsPerDay * DAYS_PER_MONTH;
}

export function costPerAnswerCents(monthlyUsd: number, answersPerMonth: number): number {
	return (monthlyUsd * 100) / answersPerMonth;
}

export function formatCents(cents: number): string {
	return `about ${cents < 1 ? cents.toFixed(2) : cents.toFixed(1)} cents`;
}

const BASIC = PLANS.basic;

export const ELMO_PRICE_FACTS = {
	startingPrice: `Free self-hosted, cloud from $${CLOUD_ENTRY_PRICE_USD}/mo`,
	engines: `ChatGPT on ${PLANS.starter.name}, any ${BASIC.platformPicks} of ${STANDARD_PLATFORM_MENU.length} from $${BASIC.monthlyPriceUsd}/mo`,
	runs: `Once a day on ${PLANS.starter.name}, up to ${BASIC.standardRunsPerDay}× a day from $${BASIC.monthlyPriceUsd}/mo`,
	api: "Every plan, plus MCP",
	fit: "Teams that want public prices, API and MCP on every plan, and the option to self-host for free.",
	drawback: "It does tracking only: no content generation and no AI crawler analytics.",
};

export function elmoPlanLine(): string {
	const plans = PLAN_KEYS.map((key) => PLANS[key]);
	const list = plans
		.map(
			(p) =>
				`${p.name} $${p.monthlyPriceUsd}/mo (${p.maxPrompts} prompts, ${p.maxBrands === 1 ? "1 brand" : `${p.maxBrands} brands`})`,
		)
		.join(", ");
	return `Elmo Cloud plans: ${list}. Paying yearly saves two months.`;
}

/** What a buyer sees as the entry price, as plainly as the tool states it. */
export function startingPriceLabel(c: Competitor): string {
	const price = c.pricing?.startingPrice;
	if (price) return c.pricing?.hasFree ? `Free plan, then ${price}` : `From ${price}`;
	if (c.pricing?.hasFree) return "Free plan, paid plans by quote";
	return "Custom quote only";
}

// --- Ranked alternatives -------------------------------------------------------

interface RankedConfig {
	/** One sentence on the tool's own price, opening the meta description. */
	priceLead: string;
	slugs: string[];
}

const RANKED_ALTERNATIVES: Record<string, RankedConfig> = {
	profound: {
		priceLead: "Profound sells only custom Enterprise plans.",
		slugs: ["peec-ai", "otterly-ai", "promptwatch", "athenahq", "evertune", "scrunch", "ahrefs-brand-radar", "llmrefs"],
	},
	"peec-ai": {
		priceLead: "Peec AI starts at $95/mo and tracks 3 engines on every self-serve plan.",
		slugs: [
			"otterly-ai",
			"profound",
			"promptwatch",
			"athenahq",
			"evertune",
			"llmrefs",
			"scrunch",
			"ahrefs-brand-radar",
		],
	},
	"otterly-ai": {
		priceLead: "OtterlyAI starts at $29/mo and meters usage in credits.",
		slugs: [
			"peec-ai",
			"profound",
			"promptwatch",
			"llmrefs",
			"evertune",
			"athenahq",
			"semrush-ai-toolkit",
			"ahrefs-brand-radar",
		],
	},
};

export interface RankedAlternatives {
	tools: Competitor[];
	/** Elmo is ranked first, so the count includes it. */
	count: number;
	year: number;
	priceLead: string;
}

export function getRankedAlternatives(c: Competitor): RankedAlternatives | undefined {
	const config = RANKED_ALTERNATIVES[c.slug];
	if (!config) return undefined;
	const tools = config.slugs.map(getCompetitorBySlug).filter((t): t is Competitor => Boolean(t));
	const checked = newest([c, ...tools].map((t) => t.checkedAt)) ?? c.checkedAt;
	return { tools, count: tools.length + 1, year: Number(checked.slice(0, 4)), priceLead: config.priceLead };
}

// --- Elmo vs a tool, on the terms that decide the purchase ----------------------

export interface ElmoVsRow {
	label: string;
	elmo: string;
	competitor: string;
	competitorHas?: boolean;
}

const FOUR_TIMES_DAILY = `Up to ${BASIC.standardRunsPerDay}× daily`;
const SELF_SERVE = `Sign up and pay by card, from $${CLOUD_ENTRY_PRICE_USD}/mo`;
const OPEN_SOURCE = { label: "Open source and self-hostable", elmo: "MIT-licensed, self-host free" };

const ELMO_VS_ROWS: Record<string, ElmoVsRow[]> = {
	profound: [
		{ label: "Getting started", elmo: SELF_SERVE, competitor: "A demo and a call with sales" },
		{ label: "Published pricing", elmo: "Every plan, on the pricing page", competitor: "Enterprise is custom-quoted" },
		{ label: "How often answers are checked", elmo: FOUR_TIMES_DAILY, competitor: "Daily", competitorHas: true },
		{ label: "API and MCP access", elmo: "Every plan", competitor: "API on Enterprise only" },
		{
			label: "Usage credits",
			elmo: "None. Plans are priced by prompts and platforms",
			competitor: "AI Marketer credits, set in the contract",
		},
		{ label: "Unlimited seats", elmo: "Every plan", competitor: "Yes", competitorHas: true },
		{ ...OPEN_SOURCE, competitor: "Closed, hosted only" },
	],
	"peec-ai": [
		{
			label: "Getting started",
			elmo: SELF_SERVE,
			competitor: "Sign up and pay by card, from $95/mo",
			competitorHas: true,
		},
		{
			label: "Engines per brand",
			elmo: `Any ${BASIC.platformPicks} from $${BASIC.monthlyPriceUsd}/mo`,
			competitor: "Pick 3 on every self-serve plan",
		},
		{ label: "How often answers are checked", elmo: FOUR_TIMES_DAILY, competitor: "Daily", competitorHas: true },
		{ label: "API access", elmo: "Every plan, plus MCP", competitor: "From the $245/mo Pro plan" },
		{ label: "Unlimited seats", elmo: "Every plan", competitor: "Every plan", competitorHas: true },
		{ ...OPEN_SOURCE, competitor: "Closed, hosted only" },
	],
	"otterly-ai": [
		{
			label: "Getting started",
			elmo: SELF_SERVE,
			competitor: "Sign up and pay by card, from $29/mo",
			competitorHas: true,
		},
		{
			label: "Entry plan",
			elmo: `${PLANS.starter.maxPrompts} prompts on ChatGPT for $${PLANS.starter.monthlyPriceUsd}/mo`,
			competitor: "16 prompts on 4 engines for $29/mo",
			competitorHas: true,
		},
		{
			label: "Usage credits",
			elmo: "None. Plans are priced by prompts and platforms",
			competitor: "One credit per prompt per engine, three for Claude",
		},
		{ label: "How often answers are checked", elmo: FOUR_TIMES_DAILY, competitor: "Daily", competitorHas: true },
		{ label: "API and MCP access", elmo: "Every plan", competitor: "From the $189/mo Standard plan" },
		{ ...OPEN_SOURCE, competitor: "Closed, hosted only" },
	],
};

export function getElmoVsRows(c: Competitor): ElmoVsRow[] | undefined {
	return ELMO_VS_ROWS[c.slug];
}

// --- Pricing pages -------------------------------------------------------------

export function pricingPagePath(c: Competitor): string {
	return `/ai-visibility-tools/pricing/${c.slug}`;
}

interface PricingPageCopy {
	title: string;
	description: string;
	shortAnswer: string;
	sections: { heading: string; blocks: (string | string[])[] }[];
	faqs: FaqItem[];
}

function joinAnd(items: string[]): string {
	return new Intl.ListFormat("en", { type: "conjunction" }).format(items);
}

/** Cheapest published entry price first; tools that only quote go last. */
function entryPriceUsd(c: Competitor): number {
	const amount = c.pricing?.startingPrice?.match(/\d+(\.\d+)?/)?.[0];
	return amount ? Number(amount) : c.pricing?.hasFree ? 0 : Number.POSITIVE_INFINITY;
}

const GITHUB_ISSUE = "https://github.com/elmohq/elmo/issues/new";

const elmoCheaper = `Elmo starts at $${CLOUD_ENTRY_PRICE_USD} a month on the cloud and is free to self-host.`;

const PRICING_COPY: Record<string, (c: Competitor) => PricingPageCopy> = {
	profound: (c) => ({
		title: `Profound Pricing (${c.plans?.checkedAt.slice(0, 4)}): What It Costs & Cheaper Options · Elmo`,
		description: `Since September 2026, Profound sells only custom Enterprise plans. See what the plan includes, what is not public, and AI visibility tools with published prices from $${CLOUD_ENTRY_PRICE_USD}/mo.`,
		shortAnswer:
			"Profound has no public price. Since September 2026 it sells one Enterprise plan with custom pricing, and you need a demo call to get a quote. The earlier Starter and Growth plans are retired for new customers.",
		sections: [
			{
				heading: "What Happened to the $399 and $499 Plans?",
				blocks: [
					"Profound's pricing page says it retired its Starter and Growth plans for brands in September 2026, and that the $399 and $499 prices are no longer available for new subscriptions.",
				],
			},
			{
				heading: "What Profound Does Not Publish",
				blocks: [
					[
						"The price of the Enterprise plan",
						"How many prompts a typical contract includes",
						"Contract length and renewal terms",
						"Whether there is a trial",
					],
					"If you need these numbers, ask for them in writing on the demo call, together with the price of extra prompts and extra engines.",
				],
			},
			{
				heading: "Is Profound Worth It?",
				blocks: [
					"Profound fits a large team that wants one vendor for tracking, content agents, shopping data, and AI traffic analytics, and that needs SSO and a SOC 2 report.",
					"It is a poor fit if you want to track a few dozen prompts, see a price before a call, or start today.",
				],
			},
		],
		faqs: [
			{
				question: "How much does Profound cost?",
				answer: "Profound does not publish a price. It sells a custom Enterprise plan, quoted after a demo call.",
			},
			{
				question: "Does Profound have a free trial or a free plan?",
				answer: 'Its pricing page lists no free plan and no trial. The only button is "Get a Demo".',
			},
			{
				question: "Can I still buy Profound's Starter or Growth plan?",
				answer: "No. Profound says both plans were retired for new subscriptions in September 2026.",
			},
			{
				question: "What is a cheaper alternative to Profound?",
				answer: `${elmoCheaper} OtterlyAI, Evertune, and Peec AI also publish prices under $100 a month.`,
				links: [{ text: "Peec AI", href: "/ai-visibility-tools/pricing/peec-ai" }],
			},
			{
				question: "Is there an open-source alternative to Profound?",
				answer:
					"Yes. Elmo is open source under the MIT license. You can self-host it with unlimited prompts and pay only for your own infrastructure and model API keys.",
			},
		],
	}),
	"peec-ai": (c) => {
		const priced = (c.plans?.list ?? []).filter(
			(p): p is CompetitorPlan & { monthlyUsd: number } => p.monthlyUsd !== undefined,
		);
		const prices = priced.map((p) => `$${p.monthlyUsd}`);
		const apiFrom = priced.find((p) => p.api);
		return {
			title: `Peec AI Pricing (${c.plans?.checkedAt.slice(0, 4)}): Plans, Limits & Alternatives · Elmo`,
			description: `Peec AI costs ${prices.slice(0, -1).join(", ")} or ${prices.at(-1)} a month, with custom Enterprise pricing. See what each plan includes, the limits to know before you buy, and how the price compares.`,
			shortAnswer: `Peec AI has three public plans for brands: ${joinAnd(priced.map((p) => `${p.name} at $${p.monthlyUsd} a month`))}. Enterprise is custom. Every plan has unlimited users and daily tracking, and the three public plans each let you pick 3 AI models.`,
			sections: [
				{
					heading: "Limits to Know Before You Buy",
					blocks: [
						[
							"**Three models on every public plan.** You choose 3 from ChatGPT, Perplexity, AI Overviews, AI Mode, Gemini, and others. Tracking a fourth means moving to Enterprise.",
							"**Once a day.** Prompts run daily. AI answers change from run to run, so one run a day gives you one sample.",
							apiFrom
								? `**No API on Starter.** API access starts on the $${apiFrom.monthlyUsd}/mo ${apiFrom.name} plan. If you want your data in your own dashboard or agent, check this first.`
								: "**API on Enterprise only.** If you want your data in your own dashboard or agent, check this first.",
							"**Prompts are the meter.** 50 prompts on Starter is about 10 topics with 5 questions each.",
						],
						"Prices are for monthly billing. Peec AI's pricing page offers 15% off for annual billing.",
					],
				},
				{
					heading: "Who Peec AI Fits",
					blocks: [
						"Peec AI is a good fit for a marketing team that wants a polished hosted product with suggested actions, a Looker Studio integration on the Advanced plan, and a vendor with more than 4,000 brands and agencies on the platform.",
						"Look elsewhere if you need more than 3 engines without an Enterprise contract, API access on the entry plan, several runs a day, or the option to host the data yourself.",
					],
				},
			],
			faqs: [
				{
					question: "How much does Peec AI cost?",
					answer: `${joinAnd(priced.map((p) => `$${p.monthlyUsd} a month for ${p.name}`))}. Enterprise pricing is custom.`,
				},
				{
					question: "Does Peec AI have a free plan?",
					answer: "Its pricing page lists no free plan and no free trial.",
				},
				{
					question: "How many AI models does Peec AI track?",
					answer:
						"The Starter, Pro, and Advanced plans let you pick 3 models. Enterprise can choose from all the models Peec AI supports.",
				},
				{
					question: "Does Peec AI include API access?",
					answer: apiFrom
						? `Not on Starter. API access is included from the $${apiFrom.monthlyUsd}/mo ${apiFrom.name} plan up.`
						: "API access is listed on the Enterprise plan only.",
				},
				{
					question: "What is a cheaper alternative to Peec AI?",
					answer: `${elmoCheaper} Its $${BASIC.monthlyPriceUsd} plan tracks ${BASIC.platformPicks} engines up to ${BASIC.standardRunsPerDay} times a day.`,
				},
			],
		};
	},
};

export interface PricingPage extends PricingPageCopy {
	competitor: Competitor;
	byline: string;
	alternatives: Competitor[];
}

export function getPricingPage(slug: string): PricingPage | undefined {
	const c = getCompetitorBySlug(slug);
	const copy = PRICING_COPY[slug];
	if (!c || !copy || !c.plans) return undefined;
	const sourceHost = new URL(c.plans.source).host.replace(/^www\./, "");
	const sourcePath = new URL(c.plans.source).pathname;
	return {
		...copy(c),
		competitor: c,
		byline: `We make Elmo, an open-source alternative to ${c.name}. We last checked this page against ${sourceHost}${sourcePath} on ${formatDay(c.plans.checkedAt)}. Spot an error? [Suggest a correction](${GITHUB_ISSUE}).`,
		alternatives: [...(getRankedAlternatives(c)?.tools ?? [])].sort((a, b) => entryPriceUsd(a) - entryPriceUsd(b)),
	};
}

export const pricingPageSlugs: string[] = Object.keys(PRICING_COPY).filter((slug) => getPricingPage(slug));

export function hasPricingPage(c: Competitor): boolean {
	return pricingPageSlugs.includes(c.slug);
}

function formatDay(iso: string): string {
	return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
		month: "long",
		day: "numeric",
		year: "numeric",
		timeZone: "UTC",
	});
}

/** Elmo against a tool on the facts a pricing page can derive from both plan lists. */
export function pricingVsRows(c: Competitor): ElmoVsRow[] {
	const plans = c.plans?.list ?? [];
	const priced = plans.filter((p) => p.monthlyUsd !== undefined);
	const entry = priced[0] ?? plans[0];
	const firstApi = plans.find((p) => p.api);
	const lowest = priced.length > 0 ? `$${Math.min(...priced.map((p) => p.monthlyUsd ?? 0))}/mo` : "Custom quote";
	return [
		{
			label: "Public price",
			elmo: "Yes",
			competitor: priced.length > 0 ? "Yes" : "No",
			competitorHas: priced.length > 0,
		},
		{ label: "Lowest plan", elmo: `$${CLOUD_ENTRY_PRICE_USD}/mo, or free self-hosted`, competitor: lowest },
		{
			label: "How to start",
			elmo: "Self-serve sign-up",
			competitor: priced.length > 0 ? "Self-serve sign-up" : "Demo call",
			competitorHas: priced.length > 0,
		},
		{ label: "Engines", elmo: ELMO_PRICE_FACTS.engines, competitor: entry?.engines ?? "Not published" },
		{ label: "How often prompts run", elmo: ELMO_PRICE_FACTS.runs, competitor: entry?.frequency ?? "Not published" },
		{
			label: "API access",
			elmo: ELMO_PRICE_FACTS.api,
			competitor: firstApi ? `${firstApi.name} plan${firstApi === plans.at(-1) ? "" : " and up"}` : "Not listed",
			competitorHas: firstApi === entry,
		},
		{
			label: "Seats",
			elmo: "Unlimited",
			competitor: entry?.users ?? "Not published",
			competitorHas: entry?.users === "Unlimited",
		},
		{
			label: "Self-hosted option",
			elmo: "Yes, free and open source (MIT)",
			competitor: c.features.openSource ? "Yes" : "No",
			competitorHas: c.features.openSource === true,
		},
	];
}

export interface CostPerAnswerRow {
	plan: string;
	price: string;
	answers: string;
	cost: string;
}

/** Only rows we can derive: a published price and a published (or computed) answer count. */
export function costPerAnswerRows(c: Competitor): CostPerAnswerRow[] {
	const theirs = (c.plans?.list ?? []).flatMap((p) =>
		p.monthlyUsd !== undefined && p.answersPerMonth
			? [
					{
						plan: `${c.name} ${p.name}`,
						price: `$${p.monthlyUsd}`,
						answers: p.answersPerMonth.toLocaleString("en-US"),
						cost: formatCents(costPerAnswerCents(p.monthlyUsd, p.answersPerMonth)),
					},
				]
			: [],
	);
	if (theirs.length === 0) return [];
	const ours = PLAN_KEYS.map((key) => PLANS[key]).map((p) => {
		const answers = elmoAnswersPerMonth(p);
		const engines = p.platformPicks === 1 ? "ChatGPT" : `${p.platformPicks} engines`;
		const runs = p.standardRunsPerDay === 1 ? "daily" : `${p.standardRunsPerDay} times a day`;
		return {
			plan: `Elmo ${p.name}`,
			price: `$${p.monthlyPriceUsd}`,
			answers: `Up to ${answers.toLocaleString("en-US")} (${p.maxPrompts} prompts, ${engines}, ${runs})`,
			cost: formatCents(costPerAnswerCents(p.monthlyPriceUsd, answers)),
		};
	});
	return [
		...theirs,
		...ours,
		{ plan: "Elmo self-hosted", price: "Free", answers: "Unlimited", cost: "Your own API and server costs" },
	];
}
