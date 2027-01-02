/**
 * Coarse per-run estimates for usage_events, to be checked against real invoices.
 * They are public, so if they ever approach list prices, move them to config.
 */

const PROVIDER_COST_ESTIMATES_USD: Record<string, number> = {
	// Exact, not rounded: one flat price per search on every engine.
	searchapi: 0.004,
	olostep: 0.01,
	brightdata: 0.01,
	oxylabs: 0.01,
	cloro: 0.01,
	dataforseo: 0.005,
	"openai-api": 0.01,
	"anthropic-api": 0.01,
	"mistral-api": 0.005,
	"gemini-api": 0.005,
	"zai-api": 0.005,
	openrouter: 0.005,
	stub: 0,
};

// The Anthropic estimate assumes Sonnet 5 pricing and a typical answer length.

/** Anthropic bills native web search per use (plus tokens); max_uses is 1. */
const ANTHROPIC_WEB_SEARCH_SURCHARGE_USD = 0.01;
/** Z.ai bills its web_search tool per use on top of tokens. */
const ZAI_WEB_SEARCH_SURCHARGE_USD = 0.01;
/** Mistral bills its web_search connector per call on top of tokens, with no per-run cap; this assumes one call per run. */
const MISTRAL_WEB_SEARCH_SURCHARGE_USD = 0.03;

/**
 * Gemini bills Google Search grounding per search query it issues (plus tokens),
 * with no per-call cap; this assumes one query per run.
 */
const GEMINI_GROUNDING_SURCHARGE_USD = 0.014;

export function estimateRunCostUsd(provider: string | null, webSearchEnabled: boolean): number | null {
	if (!provider) return null;
	const base = PROVIDER_COST_ESTIMATES_USD[provider];
	if (base === undefined) return null;
	if (provider === "anthropic-api" && webSearchEnabled) {
		return base + ANTHROPIC_WEB_SEARCH_SURCHARGE_USD;
	}
	if (provider === "gemini-api" && webSearchEnabled) {
		return base + GEMINI_GROUNDING_SURCHARGE_USD;
	}
	if (provider === "mistral-api" && webSearchEnabled) {
		return base + MISTRAL_WEB_SEARCH_SURCHARGE_USD;
	}
	if (provider === "zai-api" && webSearchEnabled) {
		return base + ZAI_WEB_SEARCH_SURCHARGE_USD;
	}
	return base;
}

// A value outside numeric(12, 6) would lose the entire usage event.
function validCost(cost: number | undefined): cost is number {
	return typeof cost === "number" && cost >= 0 && cost <= 999999.999999;
}

export function runCostUsd(input: {
	provider: string | null;
	webSearchEnabled: boolean;
	billedUsd?: number;
	billedCredits?: number;
}): number | null {
	if (validCost(input.billedUsd)) return input.billedUsd;
	if (input.provider === "cloro" && typeof input.billedCredits === "number" && input.billedCredits >= 0) {
		if (input.billedCredits === 0) return 0;
		const rate = Number(process.env.CLORO_USD_PER_CREDIT?.trim() || undefined);
		const cost = input.billedCredits * rate;
		if (validCost(cost)) return cost;
	}
	return estimateRunCostUsd(input.provider, input.webSearchEnabled);
}

export const PROJECTION_DAYS_PER_MONTH = 30;

/** Self-hosted only, and as coarse as the estimates above, so present it as an estimate. */
export function projectMonthlyTargetCostUsd(input: {
	costPerRunUsd: number | null;
	enabledPrompts: number;
	runsPerDay: number;
	replication: number;
}): number | null {
	if (input.costPerRunUsd === null) return null;
	const runs = input.enabledPrompts * input.runsPerDay * input.replication * PROJECTION_DAYS_PER_MONTH;
	return input.costPerRunUsd * runs;
}
