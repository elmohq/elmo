import { costPer1kAnswersUsd, PLAN_KEYS, PLANS } from "@workspace/config/plans";

export interface PlanValueRow {
	vendor: string;
	plan: string;
	monthlyPriceUsd: number;
	costPer1kUsd: number;
	competitorSlug?: string;
}

export const PLAN_VALUE_AS_OF = "2026-12-07";

interface CompetitorPlan {
	vendor: string;
	plan: string;
	monthlyPriceUsd: number;
	monthlyAnswers: number;
	competitorSlug: string;
}

const COMPETITOR_PLANS: CompetitorPlan[] = [
	{ vendor: "Otterly", plan: "Premium", monthlyPriceUsd: 489, monthlyAnswers: 50000, competitorSlug: "otterly-ai" },
	{ vendor: "Otterly", plan: "Standard", monthlyPriceUsd: 189, monthlyAnswers: 15000, competitorSlug: "otterly-ai" },
	{ vendor: "Otterly", plan: "Lite", monthlyPriceUsd: 29, monthlyAnswers: 2000, competitorSlug: "otterly-ai" },
	{
		vendor: "Promptmonitor",
		plan: "Pro",
		monthlyPriceUsd: 149,
		monthlyAnswers: 14000,
		competitorSlug: "promptmonitor",
	},
	{
		vendor: "Promptmonitor",
		plan: "Growth",
		monthlyPriceUsd: 79,
		monthlyAnswers: 4500,
		competitorSlug: "promptmonitor",
	},
	{
		vendor: "Promptmonitor",
		plan: "Starter",
		monthlyPriceUsd: 39,
		monthlyAnswers: 2250,
		competitorSlug: "promptmonitor",
	},
	{ vendor: "Scrunch", plan: "Core", monthlyPriceUsd: 250, monthlyAnswers: 15000, competitorSlug: "scrunch" },
	{
		vendor: "Ahrefs",
		plan: "Lite + Scale",
		monthlyPriceUsd: 379,
		monthlyAnswers: 25150,
		competitorSlug: "ahrefs-brand-radar",
	},
	{
		vendor: "Ahrefs",
		plan: "Lite + Growth",
		monthlyPriceUsd: 229,
		monthlyAnswers: 7150,
		competitorSlug: "ahrefs-brand-radar",
	},
	{
		vendor: "Ahrefs",
		plan: "Lite + Basic",
		monthlyPriceUsd: 179,
		monthlyAnswers: 2650,
		competitorSlug: "ahrefs-brand-radar",
	},
	{ vendor: "Peec", plan: "Advanced", monthlyPriceUsd: 495, monthlyAnswers: 31500, competitorSlug: "peec-ai" },
	{ vendor: "Peec", plan: "Pro", monthlyPriceUsd: 245, monthlyAnswers: 13500, competitorSlug: "peec-ai" },
	{ vendor: "Peec", plan: "Starter", monthlyPriceUsd: 95, monthlyAnswers: 4500, competitorSlug: "peec-ai" },
	{ vendor: "Rankscale", plan: "Enterprise", monthlyPriceUsd: 780, monthlyAnswers: 48000, competitorSlug: "rankscale" },
	{ vendor: "Rankscale", plan: "Growth", monthlyPriceUsd: 385, monthlyAnswers: 22000, competitorSlug: "rankscale" },
	{ vendor: "Rankscale", plan: "Pro+", monthlyPriceUsd: 229, monthlyAnswers: 12000, competitorSlug: "rankscale" },
	{ vendor: "Rankscale", plan: "Pro", monthlyPriceUsd: 99, monthlyAnswers: 4800, competitorSlug: "rankscale" },
	{ vendor: "Writesonic", plan: "Growth", monthlyPriceUsd: 499, monthlyAnswers: 18000, competitorSlug: "writesonic" },
	{ vendor: "Writesonic", plan: "Basic", monthlyPriceUsd: 249, monthlyAnswers: 9000, competitorSlug: "writesonic" },
	{ vendor: "Writesonic", plan: "Starter", monthlyPriceUsd: 99, monthlyAnswers: 4500, competitorSlug: "writesonic" },
	{ vendor: "AthenaHQ", plan: "Starter", monthlyPriceUsd: 295, monthlyAnswers: 3600, competitorSlug: "athenahq" },
];

const COMPETITOR_ROWS: PlanValueRow[] = COMPETITOR_PLANS.map(({ monthlyAnswers, ...plan }) => ({
	...plan,
	costPer1kUsd: (plan.monthlyPriceUsd * 1000) / monthlyAnswers,
}));

export const ELMO_VENDOR = "Elmo";

export const ELMO_VALUE_ROWS: PlanValueRow[] = PLAN_KEYS.map((key) => ({
	vendor: ELMO_VENDOR,
	plan: PLANS[key].name,
	monthlyPriceUsd: PLANS[key].monthlyPriceUsd,
	costPer1kUsd: costPer1kAnswersUsd(PLANS[key]),
}));

export const PLAN_VALUE_ROWS: PlanValueRow[] = [...ELMO_VALUE_ROWS, ...COMPETITOR_ROWS].sort(
	(a, b) => a.costPer1kUsd - b.costPer1kUsd,
);

export function isElmoRow(row: PlanValueRow): boolean {
	return row.vendor === ELMO_VENDOR;
}

export function valueRowsForCompetitor(slug: string): PlanValueRow[] {
	return PLAN_VALUE_ROWS.filter((row) => row.competitorSlug === slug);
}
