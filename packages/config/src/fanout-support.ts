import { isOpenRouterPerplexity, type ModelConfig } from "./scrape-targets";

export type FanoutSupport =
	{ status: "supported" } | { status: "discontinued"; since: string } | { status: "never" } | { status: "unknown" };

const SUPPORTED = { status: "supported" } as const;
const NEVER = { status: "never" } as const;
const discontinued = (since: string) => ({ status: "discontinued", since }) as const;

// From the scheduled provider tests; apps/worker/scripts/fanout-support-report.ts
// checks this table against them. Keys are `model:provider`, `model:provider:pinned`
// for a target with a version slug, or `*:provider` for every model on a provider.
const FANOUT_SUPPORT: Record<string, FanoutSupport> = {
	"chatgpt:cloro": SUPPORTED,
	"chatgpt:dataforseo": SUPPORTED,
	"chatgpt:olostep": SUPPORTED,
	"chatgpt:openai-api": SUPPORTED,
	"chatgpt:oxylabs": SUPPORTED,
	"chatgpt:searchapi": SUPPORTED,
	"chatgpt:brightdata": discontinued("2026-09-27"),

	"claude:anthropic-api": SUPPORTED,

	"bing-ai-mode:cloro": NEVER,
	"bing-ai-mode:searchapi": NEVER,

	"meta:cloro": discontinued("2026-12-16"),

	"gemini:dataforseo:pinned": SUPPORTED,
	"gemini:dataforseo": NEVER,
	"gemini:brightdata": NEVER,
	"gemini:cloro": NEVER,
	"gemini:olostep": NEVER,
	"gemini:searchapi": NEVER,

	"google-ai-mode:brightdata": NEVER,
	"google-ai-mode:cloro": NEVER,
	"google-ai-mode:dataforseo": NEVER,
	"google-ai-mode:olostep": NEVER,
	"google-ai-mode:oxylabs": NEVER,
	"google-ai-mode:searchapi": NEVER,

	"google-ai-overview:brightdata": NEVER,
	"google-ai-overview:cloro": NEVER,
	"google-ai-overview:dataforseo": NEVER,
	"google-ai-overview:olostep": NEVER,
	"google-ai-overview:oxylabs": NEVER,
	"google-ai-overview:searchapi": NEVER,

	"perplexity:dataforseo": NEVER,

	"mistral:mistral-api": SUPPORTED,

	"gemini:gemini-api": SUPPORTED,
	"*:zai-api": NEVER,

	"*:openrouter": SUPPORTED,
	"*:stub": NEVER,
};

export function getFanoutSupport(target: ModelConfig): FanoutSupport {
	const { model, provider, version } = target;
	if (provider === "openrouter" && version && isOpenRouterPerplexity(version)) return NEVER;
	return (
		(version ? FANOUT_SUPPORT[`${model}:${provider}:pinned`] : undefined) ??
		FANOUT_SUPPORT[`${model}:${provider}`] ??
		FANOUT_SUPPORT[`*:${provider}`] ?? { status: "unknown" }
	);
}
