import { createOpenAI, openai } from "@ai-sdk/openai";
import { generateText, type InferToolOutput } from "ai";
import { getCredential } from "../../secrets";
import {
	API_PROVIDER_MAX_OUTPUT_TOKENS,
	configuredWhen,
	OPENAI_WEB_SEARCH_CONTEXT_SIZE,
	OPENAI_WEB_SEARCH_MAX_TOOL_CALLS,
	RESEARCH_WEB_SEARCH_CONTEXT_SIZE,
	RESEARCH_WEB_SEARCH_MAX_USES,
	reportedWebQueries,
	warnIfOutputCapped,
} from "../config";
import type {
	Provider,
	ProviderOptions,
	ScrapeResult,
	StructuredResearchOptions,
	StructuredResearchResult,
} from "../types";
import { structuredResearch } from "./ai-sdk";
import { nonEmptyStrings } from "./scrape-shared";

const DEFAULT_RESEARCH_MODEL = "gpt-6-luna";
const OPENAI_DEFAULT_BASE_URL = "https://api.openai.com/v1";

function getOpenAIResponsesModel(model: string) {
	const apiKey = getCredential("OPENAI_API_KEY");
	// Always passed: the SDK otherwise reads OPENAI_BASE_URL raw and throws on a blank one.
	const baseURL = process.env.OPENAI_BASE_URL?.trim().replace(/\/+$/, "") || OPENAI_DEFAULT_BASE_URL;
	const provider = createOpenAI({ apiKey, baseURL });
	return provider.responses(model);
}

type WebSearchOutput = InferToolOutput<ReturnType<typeof openai.tools.webSearch>>;

/**
 * The query comes back on the tool result, not the call, whose input is empty.
 * `output` is `unknown` because `tools` is conditional, so callers match `toolName`
 * first; the SDK's shape still catches a renamed field.
 */
function webSearchQueries(output: unknown): string[] {
	const action = (output as WebSearchOutput).action;
	if (action?.type !== "search") return [];
	return nonEmptyStrings([action.query, ...(action.queries ?? [])]);
}

function isResponsesPayload(body: unknown): body is { output: unknown[] } {
	return Array.isArray((body as { output?: unknown } | null | undefined)?.output);
}

function rebuildRawOutput(result: { text: string; sources: readonly { sourceType: string }[] }) {
	const annotations = result.sources
		.filter((source): source is typeof source & { url: string; title?: string } => source.sourceType === "url")
		.map((source) => ({ type: "url_citation", url: source.url, title: source.title }));
	return {
		output: [{ type: "message", content: [{ type: "output_text", text: result.text, annotations }] }],
	};
}

async function runOpenAI(prompt: string, model: string, options?: ProviderOptions): Promise<ScrapeResult> {
	const webSearch = options?.webSearch === true;
	const userLocation = options?.country
		? { userLocation: { type: "approximate" as const, country: options.country } }
		: {};

	const result = await generateText({
		// Routed through getOpenAIResponsesModel (not the bare `openai` global,
		// which reads process.env internally) so overlay credentials apply here.
		model: getOpenAIResponsesModel(model),
		prompt,
		maxOutputTokens: API_PROVIDER_MAX_OUTPUT_TOKENS["openai-api"],
		toolChoice: webSearch ? "auto" : "none",
		...(webSearch
			? {
					tools: {
						web_search: openai.tools.webSearch({
							searchContextSize: OPENAI_WEB_SEARCH_CONTEXT_SIZE,
							...userLocation,
						}),
					},
					providerOptions: { openai: { maxToolCalls: OPENAI_WEB_SEARCH_MAX_TOOL_CALLS } },
				}
			: {}),
	});

	warnIfOutputCapped("openai-api", model, result.finishReason);

	// The payload's web_search_call items are the only record of what the model
	// searched; the rebuilt fallback carries the answer and citations but none.
	const body = result.response?.body;
	const rawOutput = isResponsesPayload(body) ? body : rebuildRawOutput(result);

	const webQueries = result.content.flatMap((part) =>
		part.type === "tool-result" && part.toolName === "web_search" ? webSearchQueries(part.output) : [],
	);

	return {
		rawOutput,
		webQueries: reportedWebQueries(webQueries, { webSearch: options?.webSearch ?? false }),
		modelVersion: model,
	};
}

export const openaiApi: Provider = {
	id: "openai-api",
	name: "OpenAI API",
	access: "api",
	docsAnchor: "direct-model-apis",

	isConfigured: configuredWhen("OPENAI_API_KEY"),

	localizes: (config) => config.webSearch,

	async run(_model: string, prompt: string, options?: ProviderOptions): Promise<ScrapeResult> {
		const version = options?.version ?? DEFAULT_RESEARCH_MODEL;
		return runOpenAI(prompt, version, options);
	},

	async runStructuredResearch<T>({
		prompt,
		schema,
		webSearch = true,
	}: StructuredResearchOptions<T>): Promise<StructuredResearchResult<T>> {
		const object = await structuredResearch(getOpenAIResponsesModel(DEFAULT_RESEARCH_MODEL), {
			prompt,
			schema,
			...(webSearch
				? {
						tools: {
							web_search: openai.tools.webSearch({ searchContextSize: RESEARCH_WEB_SEARCH_CONTEXT_SIZE }),
						},
						providerOptions: { openai: { maxToolCalls: RESEARCH_WEB_SEARCH_MAX_USES } },
					}
				: {}),
		});
		return { object, modelVersion: DEFAULT_RESEARCH_MODEL };
	},
};
