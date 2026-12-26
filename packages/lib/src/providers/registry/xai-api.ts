import { z } from "zod";
import { getCredential } from "../../secrets";
import { API_PROVIDER_MAX_OUTPUT_TOKENS, configuredWhen, reportedWebQueries, warnIfOutputCapped } from "../config";
import type {
	Provider,
	ProviderOptions,
	ScrapeResult,
	StructuredResearchOptions,
	StructuredResearchResult,
} from "../types";
import { parseSchemaJson } from "./ai-sdk";

// xAI serves an OpenAI-compatible Responses API. Grok used to be reachable only
// through OpenRouter here because its consumer surface went behind a login; the
// API is the supported path, so this calls it directly and drops the reseller.
const DEFAULT_XAI_BASE_URL = "https://api.grok.com/v1";
const DEFAULT_MODEL = "grok-4.7";
const DEFAULT_RESEARCH_MODEL = "grok-4.7";

function xaiBaseUrl(): string {
	return (process.env.XAI_BASE_URL?.trim() || DEFAULT_XAI_BASE_URL).replace(/\/+$/, "");
}

async function xaiResponses(body: object): Promise<any> {
	const res = await fetch(`${xaiBaseUrl()}/responses`, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${getCredential("XAI_API_KEY")}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify(body),
	});
	if (!res.ok) {
		throw new Error(`xAI API error (${res.status}): ${await res.text()}`);
	}
	return res.json();
}

/** A payload field that should hold a list but may be missing or malformed. */
function asList(value: unknown): any[] {
	return Array.isArray(value) ? value : [];
}

/** Citations are URLs on the response; the answer text is the output message parts. */
function responseCitations(data: any): any[] {
	return asList(data?.citations);
}

function responseText(data: any): string {
	const texts: string[] = [];
	for (const item of asList(data?.output)) {
		if (item?.type !== "message") continue;
		for (const part of asList(item?.content)) {
			if (part?.type === "output_text" && typeof part.text === "string") texts.push(part.text);
		}
	}
	return texts.join("\n");
}

/**
 * The Responses API reports a clipped answer as an incomplete response rather
 * than a finish reason, so map it onto the reason warnIfOutputCapped knows.
 */
function cappedReason(data: any): string | undefined {
	if (data?.status !== "incomplete") return undefined;
	const reason = data?.incomplete_details?.reason;
	return reason === "max_output_tokens" ? "length" : reason;
}

export const xaiApi: Provider = {
	id: "xai-api",
	name: "xAI API",
	access: "api",
	docsAnchor: "direct-model-apis",

	isConfigured: configuredWhen("XAI_API_KEY"),

	localizes: (config) => config.webSearch,

	async run(_model: string, prompt: string, options?: ProviderOptions): Promise<ScrapeResult> {
		const version = options?.version ?? DEFAULT_MODEL;
		const webSearch = options?.webSearch === true;

		const data = await xaiResponses({
			model: version,
			input: [{ role: "user", content: prompt }],
			max_output_tokens: API_PROVIDER_MAX_OUTPUT_TOKENS["xai-api"],
			...(webSearch
				? {
						tools: [
							{
								type: "web_search",
								...(options?.country ? { user_location: { type: "approximate", country: options.country } } : {}),
							},
						],
					}
				: {}),
		});

		warnIfOutputCapped("xai-api", version, cappedReason(data));

		return {
			rawOutput: data,
			// The payload carries citations, not the queries the model ran.
			webQueries: reportedWebQueries([], { webSearch, searchProven: responseCitations(data).length > 0 }),
			modelVersion: data?.model ?? version,
		};
	},

	async runStructuredResearch<T>({
		prompt,
		schema,
		webSearch = true,
	}: StructuredResearchOptions<T>): Promise<StructuredResearchResult<T>> {
		const data = await xaiResponses({
			model: DEFAULT_RESEARCH_MODEL,
			input: [{ role: "user", content: prompt }],
			text: {
				format: {
					type: "json_schema",
					name: "result",
					schema: z.toJSONSchema(schema),
				},
			},
			...(webSearch ? { tools: [{ type: "web_search" }] } : {}),
		});
		return {
			object: parseSchemaJson(schema, responseText(data)),
			modelVersion: data?.model ?? DEFAULT_RESEARCH_MODEL,
		};
	},
};
