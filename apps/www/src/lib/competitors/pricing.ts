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
	return `about ${cents.toFixed(1)} cents`;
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

/** A plain table: the first cell of each row is its row header. */
export interface PricingTable {
	head: string[];
	rows: string[][];
}

interface PricingPageCopy {
	title: string;
	description: string;
	shortAnswer: string;
	plans: PricingTable;
	plansNote?: string;
	sections: { heading: string; blocks: (string | string[])[] }[];
	costPerAnswerIntro?: string;
	laterSections: { heading: string; blocks: (string | string[])[] }[];
	vs: PricingTable;
	vsNote?: string;
	alternatives: { heading: string; slugs: string[] };
	faqs: FaqItem[];
	closing: { heading: string; body: string; secondary: "deploy" | "demo" };
}

/** Cheapest published entry price first; tools that only quote go last. */
function entryPriceUsd(c: Competitor): number {
	const amount = c.pricing?.startingPrice?.match(/\d+(\.\d+)?/)?.[0];
	return amount ? Number(amount) : c.pricing?.hasFree ? 0 : Number.POSITIVE_INFINITY;
}

const GITHUB_ISSUE = "https://github.com/elmohq/elmo/issues/new";
const STARTER = PLANS.starter;

function listAnd(items: string[]): string {
	if (items.length < 3) return items.join(" and ");
	return `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}`;
}

function elmoPlanLine(): string {
	const list = PLAN_KEYS.map((key) => PLANS[key]).map((p) => {
		const detail =
			p.maxBrands > 1
				? `${p.maxBrands} brands`
				: p.platformPicks === 1
					? "ChatGPT"
					: `any ${p.platformPicks} engines, up to ${p.standardRunsPerDay} times a day`;
		return `${p.name} $${p.monthlyPriceUsd}/mo (${p.maxPrompts} prompts, ${detail})`;
	});
	return `Elmo Cloud plans: ${list.join(", ")}. Paying yearly saves two months.`;
}

const PRICING_COPY: Record<string, (c: Competitor) => PricingPageCopy> = {
	profound: (c) => {
		const enterprise = c.plans?.list.find((p) => p.name === "Enterprise");
		return {
			title: `Profound Pricing (${c.plans?.checkedAt.slice(0, 4)}): What It Costs & Cheaper Options · Elmo`,
			description: `Profound sells only custom Enterprise plans since September 2026. See what the plan includes, what is not public, and AI visibility tools with published prices from $${CLOUD_ENTRY_PRICE_USD}/mo.`,
			shortAnswer:
				"Profound has no public price. Since September 2026 it sells one Enterprise plan with custom pricing, and you need a demo call to get a quote. The earlier Starter and Growth plans are retired for new customers.",
			plans: {
				head: ["", "Enterprise"],
				rows: [
					["Price", "Custom, by quote"],
					["How to buy", '"Get a Demo" call'],
					["Prompts tracked", enterprise?.prompts ?? "Custom"],
					["How often prompts run", enterprise?.frequency ?? "Daily"],
					["Answer engines", enterprise?.engines ?? ""],
					["Seats", enterprise?.users ?? "Unlimited"],
					["API", enterprise?.api ? "Yes" : "No"],
					[
						"Also included",
						"AI Marketer credits, Agents, Agent Analytics, Prompt Volumes, ChatGPT Shopping, SSO/SAML, SOC 2",
					],
					["Support", "Email, dedicated Slack, or a dedicated specialist"],
				],
			},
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
			laterSections: [],
			vs: {
				head: ["", "Profound", "Elmo Cloud"],
				rows: [
					["Public price", "No", "Yes"],
					["Lowest plan", "Custom quote", `$${CLOUD_ENTRY_PRICE_USD}/mo`],
					["How to start", "Demo call", "Self-serve sign-up"],
					[
						"How often prompts run",
						"Daily",
						`Once a day, or up to ${BASIC.standardRunsPerDay} times a day from $${BASIC.monthlyPriceUsd}/mo`,
					],
					["API and MCP", "Enterprise plan", "Every plan"],
					["Seats", "Unlimited", "Unlimited"],
					["Self-hosted option", "No", "Yes, free and open source (MIT)"],
				],
			},
			vsNote: elmoPlanLine(),
			alternatives: {
				heading: "Profound Alternatives With Public Prices",
				slugs: ["otterly-ai", "evertune", "peec-ai", "promptwatch", "athenahq"],
			},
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
					answer: `Elmo starts at $${CLOUD_ENTRY_PRICE_USD} a month on the cloud and is free to self-host. OtterlyAI, Evertune, and Peec AI also publish prices under $100 a month.`,
					links: [{ text: "Peec AI", href: "/ai-visibility-tools/pricing/peec-ai" }],
				},
				{
					question: "Is there an open-source alternative to Profound?",
					answer:
						"Yes. Elmo is open source under the MIT license. You can self-host it with unlimited prompts and pay only for your own infrastructure and model API keys.",
				},
			],
			closing: {
				heading: "Track Your AI Visibility Without a Sales Call.",
				body: `Plans start at $${CLOUD_ENTRY_PRICE_USD}/mo, or self-host for free.`,
				secondary: "deploy",
			},
		};
	},
	"peec-ai": (c) => {
		const list = c.plans?.list ?? [];
		const priced = list.filter((p): p is CompetitorPlan & { monthlyUsd: number } => p.monthlyUsd !== undefined);
		const prices = priced.map((p) => `$${p.monthlyUsd}`);
		const apiPlans = list.filter((p) => p.api).map((p) => p.name);
		const [first, ...rest] = priced;
		const row = (label: string, value: (p: CompetitorPlan) => string) => [label, ...list.map(value)];
		return {
			title: `Peec AI Pricing (${c.plans?.checkedAt.slice(0, 4)}): Plans, Limits & Alternatives · Elmo`,
			description: `Peec AI costs ${prices.slice(0, -1).join(", ")} or ${prices.at(-1)} a month, with custom Enterprise pricing. See what each plan includes, the limits to know before you buy, and how the price compares.`,
			shortAnswer: `Peec AI has three public plans for brands: ${listAnd([
				`${first.name} at $${first.monthlyUsd} a month`,
				...rest.map((p) => `${p.name} at $${p.monthlyUsd}`),
			])}. Enterprise is custom. Every plan has unlimited users and daily tracking, and the three public plans each let you pick 3 AI models.`,
			plans: {
				head: ["", ...list.map((p) => p.name)],
				rows: [
					row("Price a month", (p) => (p.monthlyUsd === undefined ? "Custom" : `$${p.monthlyUsd}`)),
					row("Prompts", (p) => p.prompts),
					row("AI models you can pick", (p) => p.engines.match(/^Pick (\d+)$/)?.[1] ?? "All"),
					row("How often prompts run", (p) => p.frequency),
					row("AI answers a month", (p) => p.answersPerMonth?.toLocaleString("en-US") ?? "Unlimited"),
					row("Projects", (p) => p.projects ?? ""),
					row("Countries", (p) => p.countries ?? ""),
					row("Users", (p) => p.users),
					row("API access", (p) => (p.api ? "Yes" : "No")),
					row("SSO", (p) => (p.sso ? "Yes" : "No")),
				],
			},
			plansNote: "Prices shown are for monthly billing. Peec AI's pricing page offers 15% off for annual billing.",
			sections: [
				{
					heading: "Limits to Know Before You Buy",
					blocks: [
						[
							"**Three models on every public plan.** You choose 3 from ChatGPT, Perplexity, AI Overviews, AI Mode, Gemini, and others. Tracking a fourth means moving to Enterprise.",
							"**Once a day.** Prompts run daily. AI answers change from run to run, so one run a day gives you one sample.",
							`**API on ${apiPlans[0]} and above only.** If you want your data in your own dashboard or agent, check this first.`,
							"**Prompts are the meter.** 50 prompts on Starter is about 10 topics with 5 questions each.",
						],
					],
				},
			],
			costPerAnswerIntro: 'Peec AI counts "AI answers": prompts times models times runs.',
			laterSections: [
				{
					heading: "Who Peec AI Fits",
					blocks: [
						"Peec AI is a good fit for a marketing team that wants a polished hosted product with suggested actions, a Looker Studio connector on the Advanced plan, and a large customer base.",
						"Look elsewhere if you need more than 3 engines without an Enterprise contract, API access on the entry plan, several runs a day, or the option to host the data yourself.",
					],
				},
			],
			vs: {
				head: ["", "Peec AI", "Elmo"],
				rows: [
					["Lowest plan", `$${first.monthlyUsd}/mo`, `$${CLOUD_ENTRY_PRICE_USD}/mo, or free self-hosted`],
					["Engines on the ~$100 plan", "3", String(BASIC.platformPicks)],
					["Runs a day on the ~$100 plan", "1", `Up to ${BASIC.standardRunsPerDay}`],
					[
						"API and MCP",
						`API from the $${priced.find((p) => p.api)?.monthlyUsd}/mo ${apiPlans[0]} plan`,
						"Every plan",
					],
					["Users", "Unlimited", "Unlimited"],
					["Open source", "No", "Yes, MIT license"],
				],
			},
			alternatives: {
				heading: "Peec AI Alternatives by Price",
				slugs: ["otterly-ai", "evertune", "promptwatch", "athenahq", "profound"],
			},
			faqs: [
				{
					question: "How much does Peec AI cost?",
					answer: `${listAnd([
						`$${first.monthlyUsd} a month for ${first.name}`,
						...rest.map((p) => `$${p.monthlyUsd} for ${p.name}`),
					])}. Enterprise pricing is custom.`,
				},
				{
					question: "Does Peec AI have a free plan?",
					answer: "Its pricing page lists no free plan and no free trial.",
				},
				{
					question: "How many AI models does Peec AI track?",
					answer: `The ${listAnd(priced.map((p) => p.name))} plans let you pick 3 models. Enterprise can pick from all supported models.`,
				},
				{
					question: "Does Peec AI include API access?",
					answer: `API access is listed on the ${listAnd(apiPlans)} plans.`,
				},
				{
					question: "What is a cheaper alternative to Peec AI?",
					answer: `Elmo starts at $${CLOUD_ENTRY_PRICE_USD} a month and is free to self-host. Its $${BASIC.monthlyPriceUsd} plan tracks ${BASIC.platformPicks} engines up to ${BASIC.standardRunsPerDay} times a day.`,
				},
			],
			closing: {
				heading: `Track ${BASIC.platformPicks} Engines, ${BASIC.standardRunsPerDay} Times a Day, for $${BASIC.monthlyPriceUsd}.`,
				body: `Or start at $${CLOUD_ENTRY_PRICE_USD} a month. Or self-host for free.`,
				secondary: "demo",
			},
		};
	},
};

export interface PricingPage extends PricingPageCopy {
	competitor: Competitor;
	byline: string;
	alternativeTools: Competitor[];
}

export function getPricingPage(slug: string): PricingPage | undefined {
	const c = getCompetitorBySlug(slug);
	const copy = PRICING_COPY[slug];
	if (!c || !copy || !c.plans) return undefined;
	const source = new URL(c.plans.source);
	const page = copy(c);
	return {
		...page,
		competitor: c,
		byline: `We make Elmo, an open-source alternative to ${c.name}. We last checked this page against ${source.host.replace(/^www\./, "")}${source.pathname} on ${formatDay(c.plans.checkedAt)}. Spot an error? [Suggest a correction](${GITHUB_ISSUE}).`,
		alternativeTools: page.alternatives.slugs
			.map(getCompetitorBySlug)
			.filter((t): t is Competitor => Boolean(t))
			.sort((a, b) => entryPriceUsd(a) - entryPriceUsd(b)),
	};
}

export const pricingPageSlugs: string[] = Object.keys(PRICING_COPY).filter((slug) => getPricingPage(slug));

export function hasPricingPage(c: Competitor): boolean {
	return pricingPageSlugs.includes(c.slug);
}

function formatDay(iso: string): string {
	return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
		day: "numeric",
		month: "long",
		year: "numeric",
		timeZone: "UTC",
	});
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
	const ours = [STARTER, BASIC].map((p) => {
		const answers = elmoAnswersPerMonth(p).toLocaleString("en-US");
		const engines = p.platformPicks === 1 ? "ChatGPT" : `${p.platformPicks} engines`;
		const runs = p.standardRunsPerDay === 1 ? "daily" : `${p.standardRunsPerDay} times a day`;
		return {
			plan: `Elmo ${p.name}`,
			price: `$${p.monthlyPriceUsd}`,
			answers: `${p.standardRunsPerDay > 1 ? "up to " : ""}${answers} (${p.maxPrompts} prompts, ${engines}, ${runs})`,
			cost: formatCents(costPerAnswerCents(p.monthlyPriceUsd, elmoAnswersPerMonth(p))),
		};
	});
	return [
		...theirs,
		...ours,
		{ plan: "Elmo self-hosted", price: "Free", answers: "Unlimited", cost: "Your own API and server costs" },
	];
}
