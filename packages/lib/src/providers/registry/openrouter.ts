import { isOpenRouterPerplexity } from "@workspace/config/scrape-targets";
import { getCredential } from "../../secrets";
import { openRouterSources, tryExtractTextContent } from "../../text-extraction";
import { API_PROVIDER_MAX_OUTPUT_TOKENS, configuredWhen, reportedWebQueries, warnIfOutputCapped } from "../config";
import type {
	Provider,
	ProviderOptions,
	ScrapeResult,
	StructuredResearchOptions,
	StructuredResearchResult,
} from "../types";
import { jsonSchemaResponseFormat, parseSchemaJson } from "./ai-sdk";
import { nonEmptyStrings } from "./scrape-shared";

const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";
const OPENROUTER_API_URL = `${OPENROUTER_BASE_URL}/chat/completions`;
const OPENROUTER_RESPONSES_URL = `${OPENROUTER_BASE_URL}/responses`;
// Must be a family with OpenRouter's *native* web-search plugin (vs the Exa
// fallback); per the docs that's OpenAI, Anthropic, Perplexity, and xAI.
const DEFAULT_RESEARCH_MODEL = "anthropic/claude-sonnet-5.5";

function openrouterHeaders(): Record<string, string> {
	return {
		Authorization: `Bearer ${getCredential("OPENROUTER_API_KEY")}`,
		"Content-Type": "application/json",
		"HTTP-Referer": process.env.APP_URL ?? "https://github.com/elmohq/elmo",
		"X-Title": "Elmo AEO",
	};
}

// xAI ignores OpenRouter's search caps and runs eight or more searches per
// grounded answer, so reasoning effort is the only lever on Grok's cost.
function reasoningFor(modelSlug: string): Record<string, unknown> {
	return modelSlug.startsWith("x-ai/") ? { reasoning: { effort: "minimal" } } : {};
}

type OpenRouterResponse = {
	model?: string;
	status: string;
	error_type?: string;
	error?: { code?: string | number } | null;
	incomplete_details?: { reason?: string } | null;
	usage?: { server_tool_use_details?: { web_search_requests?: number } };
	output: {
		type: string;
		status?: string;
		action?: { type: string; query?: unknown; queries?: unknown };
	}[];
};

function webQueries(data: OpenRouterResponse): string[] {
	const searches = data.output.filter(
		(item) =>
			(item?.type === "web_search_call" || item?.type === "openrouter:web_search") &&
			(!item.status || item.status === "completed") &&
			(!item.action || item.action.type === "search"),
	);
	const queries = searches.flatMap(({ action }) =>
		nonEmptyStrings([action?.query, ...nonEmptyStrings(action?.queries)]),
	);
	const billedSearches = data.usage?.server_tool_use_details?.web_search_requests ?? 0;
	return reportedWebQueries([...new Set(queries)], {
		searchProven: searches.length > 0 || billedSearches > 0 || openRouterSources(data.output).length > 0,
	});
}

async function runResponses(modelSlug: string, prompt: string, webSearch: boolean): Promise<ScrapeResult> {
	const res = await fetch(OPENROUTER_RESPONSES_URL, {
		method: "POST",
		headers: openrouterHeaders(),
		body: JSON.stringify({
			model: modelSlug,
			input: prompt,
			max_output_tokens: API_PROVIDER_MAX_OUTPUT_TOKENS.openrouter,
			...(webSearch && !isOpenRouterPerplexity(modelSlug) && { tools: [{ type: "openrouter:web_search" }] }),
			...reasoningFor(modelSlug),
		}),
	});
	const data: OpenRouterResponse | null = await res.json().catch(() => null);
	const stopped = data?.status === "incomplete" ? data.incomplete_details?.reason : undefined;
	const finished = data?.status === "completed" || stopped === "max_output_tokens" || stopped === "content_filter";
	if (!res.ok || data?.error || !finished || !Array.isArray(data?.output)) {
		const reason = data?.error_type ?? data?.error?.code ?? data?.incomplete_details?.reason ?? data?.status;
		const code = /^[a-z0-9_]{1,64}$/i.test(String(reason ?? "")) ? reason : "unknown";
		throw new Error(`OpenRouter Responses API failed (HTTP ${res.status}, model=${modelSlug}, reason=${code})`);
	}
	if (!tryExtractTextContent(data, "openrouter")) {
		throw new Error(
			`OpenRouter Responses API returned no answer (model=${modelSlug}, status=${stopped ?? data.status})`,
		);
	}

	if (stopped === "max_output_tokens") warnIfOutputCapped("openrouter", modelSlug, "length");

	return {
		rawOutput: data,
		webQueries: webQueries(data),
		modelVersion: data.model ?? modelSlug,
	};
}

export const openrouter: Provider = {
	id: "openrouter",
	name: "OpenRouter",
	access: "api",
	docsAnchor: "direct-model-apis",

	isConfigured: configuredWhen("OPENROUTER_API_KEY"),

	async runStructuredResearch<T>({
		prompt,
		schema,
		webSearch = true,
	}: StructuredResearchOptions<T>): Promise<StructuredResearchResult<T>> {
		// Raw fetch: the AI SDK's OpenAI-compat path drops `tools` and `provider`.
		const body: Record<string, unknown> = {
			model: DEFAULT_RESEARCH_MODEL,
			messages: [{ role: "user", content: prompt }],
			response_format: jsonSchemaResponseFormat(schema),
		};
		if (webSearch) {
			body.tools = [{ type: "openrouter:web_search", parameters: { engine: "native" } }];
			// The only host with native search that enforces response_format after searching.
			body.provider = { only: ["anthropic"] };
		}
		const res = await fetch(OPENROUTER_API_URL, {
			method: "POST",
			headers: openrouterHeaders(),
			body: JSON.stringify(body),
		});
		if (!res.ok) {
			throw new Error(`OpenRouter API error (${res.status}): ${await res.text()}`);
		}
		const data: any = await res.json();
		const content = data?.choices?.[0]?.message?.content;
		if (typeof content !== "string") {
			throw new Error(`OpenRouter returned no JSON content (model=${DEFAULT_RESEARCH_MODEL})`);
		}
		return {
			object: parseSchemaJson(schema, content),
			// The alias we sent, not the dated version OpenRouter resolved, as the other direct APIs report.
			modelVersion: DEFAULT_RESEARCH_MODEL,
		};
	},

	async run(model: string, prompt: string, options?: ProviderOptions): Promise<ScrapeResult> {
		const version = options?.version;
		if (!version) {
			throw new Error(
				`OpenRouter requires a version slug in SCRAPE_TARGETS. ` +
					`Example: ${model}:openrouter:openai/gpt-5-mini:online`,
			);
		}

		return runResponses(version.replace(/:online$/, ""), prompt, options?.webSearch ?? false);
	},
};
