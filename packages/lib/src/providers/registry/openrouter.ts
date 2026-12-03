import { getCredential } from "../../secrets";
import { type Citation, extractCitationsFromOpenRouter, normalizeCitationTitle } from "../../text-extraction";
import { API_PROVIDER_MAX_OUTPUT_TOKENS, configuredWhen, reportedWebQueries, warnIfOutputCapped } from "../config";
import type {
	Provider,
	ProviderOptions,
	ScrapeResult,
	StructuredResearchOptions,
	StructuredResearchResult,
} from "../types";
import { jsonSchemaResponseFormat, parseSchemaJson } from "./ai-sdk";
import { failureDetails, nonEmptyStrings } from "./scrape-shared";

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

// Grounded runs go through the Responses endpoint because, unlike Chat Completions,
// it returns the query behind each web search.
async function runWithWebSearch(modelSlug: string, prompt: string): Promise<ScrapeResult> {
	const res = await fetch(OPENROUTER_RESPONSES_URL, {
		method: "POST",
		headers: openrouterHeaders(),
		body: JSON.stringify({
			model: modelSlug,
			input: prompt,
			max_output_tokens: API_PROVIDER_MAX_OUTPUT_TOKENS.openrouter,
			tools: [{ type: "openrouter:web_search" }],
			...reasoningFor(modelSlug),
		}),
	});
	if (!res.ok) {
		throw new Error(`OpenRouter API error (${res.status}): ${await res.text()}`);
	}

	const data: any = await res.json();
	if (data?.error || data?.status === "failed" || !Array.isArray(data?.output)) {
		throw new Error(`OpenRouter Responses API failed (model=${modelSlug})${failureDetails(data?.error)}`);
	}
	const answered = data.output.some(
		(item: any) =>
			item?.type === "message" && item.content?.some((c: any) => c?.type === "output_text" && c.text?.trim()),
	);
	if (!answered) {
		throw new Error(`OpenRouter Responses API returned no answer (model=${modelSlug}, status=${data.status})`);
	}

	warnIfOutputCapped(
		"openrouter",
		modelSlug,
		data.incomplete_details?.reason === "max_output_tokens" ? "length" : null,
	);

	const searches = data.output.filter((item: any) => item?.action?.type === "search");
	const queries = nonEmptyStrings(searches.flatMap((item: any) => [item.action.query, ...(item.action.queries ?? [])]));
	return {
		rawOutput: data,
		webQueries: reportedWebQueries([...new Set(queries)], {
			searchProven: searches.length > 0 || extractCitationsFromOpenRouter(data).length > 0,
		}),
		modelVersion: data.model ?? modelSlug,
	};
}

function extractCitationsFromOpenRouterResponse(data: any): Citation[] {
	const citations: Citation[] = [];
	let idx = 0;
	const seen = new Set<string>();
	const annotations = data?.choices?.[0]?.message?.annotations ?? [];
	for (const ann of annotations) {
		if (ann?.type !== "url_citation") continue;
		// OpenRouter nests citation data under url_citation, but also support flat layout
		const cite = ann.url_citation ?? ann;
		const url = cite.url;
		if (!url || typeof url !== "string" || !url.startsWith("http")) continue;
		if (seen.has(url)) continue;
		seen.add(url);
		try {
			const parsed = new URL(url);
			citations.push({
				url,
				title: normalizeCitationTitle(cite.title),
				domain: parsed.hostname.replace(/^www\./, ""),
				citationIndex: idx++,
			});
		} catch (e) {
			console.warn(`OpenRouter: skipping invalid citation URL: ${url}`, e);
		}
	}
	return citations;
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

		const modelSlug = version.replace(/:online$/, "");

		// Perplexity always searches and has no tool-use endpoint.
		if (options?.webSearch && !modelSlug.startsWith("perplexity/")) return runWithWebSearch(modelSlug, prompt);

		const body: Record<string, unknown> = {
			model: modelSlug,
			messages: [{ role: "user", content: prompt }],
			max_tokens: API_PROVIDER_MAX_OUTPUT_TOKENS.openrouter,
			...reasoningFor(modelSlug),
		};

		// Raw fetch: the SDK's ChatAssistantMessage schema strips the annotations
		// that carry web search citations.
		const res = await fetch(OPENROUTER_API_URL, {
			method: "POST",
			headers: openrouterHeaders(),
			body: JSON.stringify(body),
		});

		if (!res.ok) {
			throw new Error(`OpenRouter API error (${res.status}): ${await res.text()}`);
		}

		const data: any = await res.json();

		warnIfOutputCapped("openrouter", modelSlug, data?.choices?.[0]?.finish_reason);

		const citations = extractCitationsFromOpenRouterResponse(data);

		return {
			rawOutput: data,
			// Chat Completions doesn't expose the search queries the model made internally.
			webQueries: reportedWebQueries([], { searchProven: citations.length > 0 }),
			modelVersion: data?.model ?? modelSlug,
		};
	},
};
