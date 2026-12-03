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
	openrouter: 0.005,
	stub: 0,
};

// The Anthropic estimate assumes Sonnet 5 pricing and a typical answer length.

/** Anthropic bills native web search per use (plus tokens). OpenRouter passes the same price through for Claude, uncapped, so a run there can search more than once. */
const ANTHROPIC_WEB_SEARCH_SURCHARGE_USD = 0.01;

function usesAnthropicWebSearch(provider: string, version: string | undefined): boolean {
	return provider === "anthropic-api" || (provider === "openrouter" && (version?.startsWith("anthropic/") ?? false));
}

export function estimateRunCostUsd(target: {
	provider: string | null;
	webSearch: boolean;
	version?: string;
}): number | null {
	const { provider, webSearch, version } = target;
	if (!provider) return null;
	const base = PROVIDER_COST_ESTIMATES_USD[provider];
	if (base === undefined) return null;
	if (webSearch && usesAnthropicWebSearch(provider, version)) {
		return base + ANTHROPIC_WEB_SEARCH_SURCHARGE_USD;
	}
	return base;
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
