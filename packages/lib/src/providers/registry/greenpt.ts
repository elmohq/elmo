import { getCredential } from "../../secrets";
import {
	API_PROVIDER_MAX_OUTPUT_TOKENS,
	configuredWhen,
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
import { jsonSchemaResponseFormat, parseSchemaJson, withSchemaInstructions } from "./ai-sdk";
import { sleep } from "./scrape-shared";

const DEFAULT_BASE_URL = "https://api.greenpt.ai/v1";

const baseUrl = () => (process.env.GREENPT_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");

class GreenptError extends Error {
	constructor(
		readonly status: number,
		path: string,
		detail: string,
		/** How long GreenPT asks to wait before sending the request again. */
		readonly retryAfterMs?: number,
	) {
		super(`GreenPT API error (${status}) from ${path}: ${detail}`);
	}
}

async function greenptPost(path: string, body: object): Promise<any> {
	const res = await fetch(`${baseUrl()}${path}`, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${getCredential("GREENPT_API_KEY")}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify(body),
	});
	if (!res.ok) {
		const retryAfterMs = Number(res.headers.get("retry-after")) * 1000 || undefined;
		throw new GreenptError(res.status, path, await res.text(), retryAfterMs);
	}
	return res.json();
}

/** The US endpoint doesn't serve the 1214 snapshot. */
const defaultModel = () =>
	new URL(baseUrl()).hostname === "api.us.greenpt.ai" ? "deepseek-v4.1-flash-1017" : "deepseek-v4.1-flash-1214";

/**
 * The only effort every GreenPT model accepts and treats the same way each time. Left out, a
 * model's effort can change from one request to the next, which would show up as noise in trends.
 */
const REASONING_EFFORT = "high";
const MAX_SEARCHES_PER_RUN = 2;
const RESULTS_PER_SEARCH = 10;

const CITE = "Link every page you rely on in your answer, as [title](url).";
/** Without these a model that wanted another search stops at "Let me look closer" and never answers. */
const ANSWER_NOW = `You can't search any more. Answer my question in full now, using what you found. ${CITE}`;
const FINISH_NOW =
	"You can't search any more. Complete the task in full now, using what you found and what you already know.";

const webSearchTool = () => ({
	type: "function",
	function: {
		name: "web_search",
		description: `Search the web for current information, in plain words: operators such as site: don't work. Today is ${new Date().toISOString().slice(0, 10)}.`,
		parameters: {
			type: "object",
			properties: { query: { type: "string", description: "What to search for" } },
			required: ["query"],
		},
	},
});

type Message = Record<string, unknown>;

interface Searches {
	queries: string[];
	results: { title?: string; link: string }[];
}

/** Over the rate limit, no capacity or a failing model, and a model that timed out: GreenPT asks to send these again. */
const RETRYABLE_STATUSES = new Set([429, 503, 504]);
const MAX_RETRIES = 5;
const DEFAULT_RETRY_MS = 5_000;
const MAX_BACKOFF_MS = 60_000;

async function post(path: string, body: object): Promise<any> {
	for (let retry = 0; ; retry++) {
		try {
			return await greenptPost(path, body);
		} catch (error) {
			if (!(error instanceof GreenptError) || !RETRYABLE_STATUSES.has(error.status) || retry === MAX_RETRIES)
				throw error;
			const asked = error.retryAfterMs ?? DEFAULT_RETRY_MS;
			const wait = Math.max(asked, Math.min(asked * 2 ** retry, MAX_BACKOFF_MS));
			// A prompt's runs fail together, so without jitter they would all return at once too.
			await sleep(wait * (1 + Math.random() / 2));
		}
	}
}

const chat = (body: object) => post("/chat/completions", { reasoning_effort: REASONING_EFFORT, ...body });

const toolCalls = (data: any): any[] => data?.choices?.[0]?.message?.tool_calls ?? [];

function requestedQuery(call: any): string | undefined {
	try {
		const query = JSON.parse(call?.function?.arguments)?.query;
		return typeof query === "string" && query.trim() ? query.trim() : undefined;
	} catch {
		return undefined;
	}
}

async function search(query: string, searches: Searches): Promise<string> {
	let data: any;
	try {
		data = await post("/tools/websearch", { query, count: RESULTS_PER_SEARCH });
	} catch (error) {
		// The model's query was at fault, such as one with only a site: filter, so let it try another.
		if (error instanceof GreenptError && error.status === 400) return error.message;
		throw error;
	}
	const results = (data?.results ?? []).filter((result: any) => typeof result?.link === "string");
	searches.queries.push(query);
	searches.results.push(...results.map(({ title, link }: any) => ({ title, link })));
	return JSON.stringify(
		results.map(({ title, link, snippet, relevant_content }: any) => ({
			title,
			url: link,
			content: relevant_content ?? snippet,
		})),
	);
}

/** Adds the model's request and one reply per tool call to `messages`; the API rejects a call left unanswered. */
async function answerToolCalls(
	data: any,
	messages: Message[],
	searches: Searches,
	limit: number,
	note = "",
): Promise<void> {
	const calls = toolCalls(data);
	if (calls.length === 0) return;
	messages.push(data.choices[0].message);
	for (const call of calls) {
		const query = requestedQuery(call);
		let content = "Search limit reached. Answer with what you have.";
		if (!query) content = 'Invalid arguments. Send {"query": "..."}.';
		else if (searches.queries.length < limit) content = note + (await search(query, searches));
		messages.push({ role: "tool", tool_call_id: call.id, content });
	}
}

async function runWithSearch(request: { model: string; max_tokens: number }, messages: Message[]) {
	const searches: Searches = { queries: [], results: [] };
	const tools = [webSearchTool()];
	const ask = (toolChoice: "auto" | "none") => chat({ ...request, messages, tools, tool_choice: toolChoice });

	let data = await ask("auto");
	for (let round = 1; round <= MAX_SEARCHES_PER_RUN && toolCalls(data).length > 0; round++) {
		await answerToolCalls(data, messages, searches, MAX_SEARCHES_PER_RUN, `${CITE}\n`);
		const canSearchAgain = round < MAX_SEARCHES_PER_RUN && searches.queries.length < MAX_SEARCHES_PER_RUN;
		if (!canSearchAgain) messages.push({ role: "user", content: ANSWER_NOW });
		data = await ask(canSearchAgain ? "auto" : "none");
	}
	return { data, searches };
}

export const greenpt: Provider = {
	id: "greenpt",
	name: "GreenPT",
	access: "api",
	docsAnchor: "direct-model-apis",

	isConfigured: configuredWhen("GREENPT_API_KEY"),

	async run(_model: string, prompt: string, options?: ProviderOptions): Promise<ScrapeResult> {
		const version = options?.version ?? defaultModel();
		const webSearch = options?.webSearch ?? false;
		const request = { model: version, max_tokens: API_PROVIDER_MAX_OUTPUT_TOKENS.greenpt };
		const messages: Message[] = [{ role: "user", content: prompt }];

		const { data, searches } = webSearch
			? await runWithSearch(request, messages)
			: { data: await chat({ ...request, messages }), searches: { queries: [], results: [] } };
		warnIfOutputCapped("greenpt", version, data?.choices?.[0]?.finish_reason);

		return {
			rawOutput: webSearch ? { ...data, web_search: searches } : data,
			webQueries: reportedWebQueries(searches.queries, { webSearch, searchProven: false }),
			modelVersion: data?.model ?? version,
		};
	},

	async runStructuredResearch<T>({
		prompt,
		schema,
		webSearch = true,
	}: StructuredResearchOptions<T>): Promise<StructuredResearchResult<T>> {
		const model = defaultModel();
		const messages: Message[] = [
			{ role: "user", content: webSearch ? prompt : withSchemaInstructions(prompt, schema) },
		];
		const tools = [webSearchTool()];
		if (webSearch) {
			const plan = await chat({ model, messages, tools, tool_choice: "required" });
			await answerToolCalls(plan, messages, { queries: [], results: [] }, RESEARCH_WEB_SEARCH_MAX_USES);
			messages.push({ role: "user", content: withSchemaInstructions(FINISH_NOW, schema) });
		}
		// Asked for only once the searches are in: a model held to a JSON reply can't call a tool.
		const data = await chat({
			model,
			messages,
			response_format: jsonSchemaResponseFormat(schema),
			...(webSearch ? { tools, tool_choice: "none" } : {}),
		});
		const content = data?.choices?.[0]?.message?.content;
		if (typeof content !== "string" || !content.trim()) {
			throw new Error(`GreenPT returned no JSON content (model=${model})`);
		}
		return { object: parseSchemaJson(schema, content), modelVersion: data?.model ?? model };
	},
};
