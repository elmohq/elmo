import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { extractRun } from "../../text-extraction";
import { API_PROVIDER_MAX_OUTPUT_TOKENS } from "../config";
import { openrouter } from "./openrouter";

/** What a run stores: extraction reads the payload, so a provider is right only if its payload yields this. */
const stored = (result: { rawOutput: unknown }) => extractRun(result.rawOutput, "openrouter");

function sentBody(fetchMock: ReturnType<typeof vi.fn>): Record<string, unknown> {
	const [, init] = fetchMock.mock.calls[0];
	return JSON.parse((init as RequestInit).body as string);
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

const search = (query: string | null) => ({
	type: "openrouter:web_search",
	status: "completed",
	action: { type: "search", query, sources: [{ type: "url", url: "https://example.com/list" }] },
});
const message = {
	type: "message",
	role: "assistant",
	content: [
		{
			type: "output_text",
			text: "Acme leads.",
			annotations: [{ type: "url_citation", url: "https://example.com/review", title: "Review" }],
		},
	],
};
const answer = {
	model: "openai/gpt-5-mini-2025-08-07",
	status: "completed",
	output: [search("best crm 2026"), search("acme crm review"), { type: "reasoning", summary: [] }, message],
};
const uncited = { ...message, content: [{ ...message.content[0], annotations: [] }] };

function stubResponses(response: Record<string, unknown> = answer, status = 200) {
	const fetchMock = vi.fn().mockResolvedValue(Response.json(response, { status }));
	vi.stubGlobal("fetch", fetchMock);
	return fetchMock;
}

describe("openrouter run", () => {
	it("sends no search tool when webSearch is off, and reports no queries", async () => {
		const fetchMock = stubResponses({ ...answer, output: [uncited] });

		const result = await openrouter.run("chatgpt", "prompt", { webSearch: false, version: "openai/gpt-5-mini" });

		const [url] = fetchMock.mock.calls[0];
		expect(url).toBe("https://openrouter.ai/api/v1/responses");
		expect(sentBody(fetchMock).tools).toBeUndefined();
		expect(result.webQueries).toEqual([]);
		expect(stored(result).textContent).toBe("Acme leads.");
	});

	it.each([true, false])(
		"keeps Perplexity search evidence with webSearch=%s and sends no search tool",
		async (webSearch) => {
			const fetchMock = stubResponses({ ...answer, output: [message] });

			const result = await openrouter.run("perplexity", "prompt", { webSearch, version: "perplexity/sonar" });

			expect(sentBody(fetchMock).tools).toBeUndefined();
			expect(stored(result).citations.map((citation) => citation.url)).toEqual(["https://example.com/review"]);
			expect(result.webQueries).toEqual(["unavailable"]);
		},
	);

	it("asks the Responses endpoint with OpenRouter's web search tool, dropping a deprecated :online suffix", async () => {
		const fetchMock = stubResponses();

		await openrouter.run("chatgpt", "prompt", { webSearch: true, version: "openai/gpt-5-mini:online" });

		const [url] = fetchMock.mock.calls[0];
		expect(url).toBe("https://openrouter.ai/api/v1/responses");
		const body = sentBody(fetchMock);
		expect(body.model).toBe("openai/gpt-5-mini");
		expect(body.input).toBe("prompt");
		expect(body.max_output_tokens).toBe(API_PROVIDER_MAX_OUTPUT_TOKENS.openrouter);
		expect(body.tools).toEqual([{ type: "openrouter:web_search" }]);
	});

	it("reports the queries the model searched and stores its answer and citations", async () => {
		stubResponses();

		const result = await openrouter.run("chatgpt", "prompt", { webSearch: true, version: "openai/gpt-5-mini" });

		expect(result.webQueries).toEqual(["best crm 2026", "acme crm review"]);
		expect(result.rawOutput).toEqual(answer);
		expect(result.modelVersion).toBe("openai/gpt-5-mini-2025-08-07");
		expect(stored(result).textContent).toBe("Acme leads.");
		expect(stored(result).citations.map((citation) => citation.url)).toEqual(["https://example.com/review"]);
	});

	it("stores a literal answer that matches an extraction placeholder", async () => {
		const literal = { ...message, content: [{ ...message.content[0], text: "No content." }] };
		stubResponses({ ...answer, output: [search("crm"), literal] });

		const result = await openrouter.run("chatgpt", "prompt", { webSearch: true, version: "openai/gpt-5-mini" });

		expect(stored(result).textContent).toBe("No content.");
		expect(stored(result).citations.map((c) => c.url)).toEqual(["https://example.com/review"]);
	});

	it("combines native and routed searches in order without counting repeated queries or failed calls", async () => {
		stubResponses({
			...answer,
			output: [
				{
					type: "web_search_call",
					status: "completed",
					action: { type: "search", query: "best crm", queries: ["best crm", "  ", "crm pricing"] },
				},
				{ type: "web_search_call", status: "completed", action: { type: "open_page", url: "https://example.com" } },
				{ ...search("failed query"), status: "failed" },
				{ type: "file_search_call", action: { type: "search", query: "internal" } },
				search("crm reviews"),
				uncited,
			],
		});

		const result = await openrouter.run("chatgpt", "prompt", { webSearch: true, version: "openai/gpt-5-mini" });

		expect(result.webQueries).toEqual(["best crm", "crm pricing", "crm reviews"]);
	});

	it("judges only the final answer and keeps text split across citation spans together", async () => {
		const commentary = { ...message, phase: "commentary" };
		const final = {
			...message,
			phase: "final_answer",
			content: [
				{ type: "output_text", text: "Try " },
				{
					type: "output_text",
					text: "Example.",
					annotations: [{ type: "url_citation", url: "https://example.com/final" }],
				},
			],
		};
		stubResponses({ ...answer, output: [commentary, search("example reviews"), final] });

		const result = await openrouter.run("chatgpt", "prompt", { webSearch: true, version: "openai/gpt-5-mini" });

		expect(stored(result).textContent).toBe("Try Example.");
		expect(stored(result).citations.map((c) => c.url)).toEqual(["https://example.com/final"]);
		expect(result.webQueries).toEqual(["example reviews"]);
	});

	it("keeps the same URL annotations across endpoints even when OpenRouter marks every link uncited", async () => {
		const text = "See [Review](https://example.com/review).";
		const annotations = [
			{ type: "url_citation", url: "https://example.com/review", title: "Review", uncited: true },
			{ type: "url_citation", url: "https://example.com/guide", title: "Guide", uncited: true },
		];
		const legacy = {
			content: text,
			annotations: annotations.map(({ type, ...url_citation }) => ({ type, url_citation })),
		};
		stubResponses({
			...answer,
			output: [{ ...message, content: [{ type: "output_text", text, annotations }] }],
		});

		const result = await openrouter.run("chatgpt", "prompt", { webSearch: true, version: "openai/gpt-5-mini" });

		expect(stored(result)).toEqual(extractRun({ choices: [{ message: legacy }] }, "openrouter"));
		expect(stored(result).citations.map((c) => c.url)).toEqual(annotations.map((a) => a.url));
		expect(result.webQueries).toEqual(["unavailable"]);
	});

	it("keeps all answer messages after the last search when the model omits phases", async () => {
		const preamble = {
			...message,
			content: [
				{
					type: "output_text",
					text: "I'll check Example.",
					annotations: [{ type: "url_citation", url: "https://example.com/preview" }],
				},
			],
		};
		const second = { ...message, content: [{ type: "output_text", text: "Pricing varies." }] };
		stubResponses({ ...answer, output: [search("crm"), preamble, search("crm pricing"), message, second] });

		const result = await openrouter.run("claude", "prompt", { webSearch: true, version: "anthropic/claude-haiku-5.5" });

		expect(stored(result).textContent).toBe("Acme leads.\nPricing varies.");
		expect(stored(result).citations.map((c) => c.url)).toEqual(["https://example.com/review"]);
		expect(result.webQueries).toEqual(["crm", "crm pricing"]);
	});

	it("keeps a completed answer when a search record follows the message", async () => {
		const trailing = { ...search("crm pricing"), type: "web_search_call" };
		stubResponses({ ...answer, output: [{ ...message, status: "completed" }, trailing] });

		const result = await openrouter.run("chatgpt", "prompt", { webSearch: true, version: "openai/gpt-5-mini" });

		expect(stored(result).textContent).toBe("Acme leads.");
		expect(stored(result).citations.map((c) => c.url)).toEqual(["https://example.com/review"]);
		expect(result.webQueries).toEqual(["crm pricing"]);
	});

	it("rejects an unphased search preamble when the output cap cuts off the answer", async () => {
		stubResponses({
			status: "incomplete",
			incomplete_details: { reason: "max_output_tokens" },
			output: [message, { type: "web_search_call", status: "completed" }],
		});

		await expect(openrouter.run("chatgpt", "prompt", { version: "openai/gpt-5-mini" })).rejects.toThrow(
			"returned no answer",
		);
	});

	it("keeps an explicitly truncated answer followed by a search record", async () => {
		vi.spyOn(console, "warn").mockImplementation(() => {});
		stubResponses({
			status: "incomplete",
			incomplete_details: { reason: "max_output_tokens" },
			output: [{ ...message, status: "incomplete" }, search("crm pricing")],
		});

		const result = await openrouter.run("chatgpt", "prompt", { webSearch: true, version: "openai/gpt-5-mini" });

		expect(stored(result).textContent).toBe("Acme leads.");
		expect(stored(result).citations.map((c) => c.url)).toEqual(["https://example.com/review"]);
		expect(result.webQueries).toEqual(["crm pricing"]);
	});

	it.each([
		{ output: [search(null), uncited] },
		{ output: [{ type: "web_search_call", status: "completed" }, uncited] },
		{ output: [uncited], usage: { server_tool_use_details: { web_search_requests: 1 } } },
	])("marks a search without a reported query as unavailable even without citations", async (payload) => {
		stubResponses({ ...answer, ...payload });

		const result = await openrouter.run("grok", "prompt", { webSearch: true, version: "x-ai/grok-4.7" });

		expect(result.webQueries).toEqual(["unavailable"]);
	});

	it("reports no queries when the model answers without searching or citing", async () => {
		stubResponses({ ...answer, output: [uncited] });

		const result = await openrouter.run("claude", "prompt", { webSearch: true, version: "anthropic/claude-haiku-5.5" });

		expect(result.webQueries).toEqual([]);
		expect(stored(result).textContent).toBe("Acme leads.");
	});

	it("runs Grok at minimal reasoning effort to hold down the cost of a grounded answer", async () => {
		const fetchMock = stubResponses();

		await openrouter.run("grok", "prompt", { webSearch: true, version: "x-ai/grok-4.7" });

		expect(sentBody(fetchMock).reasoning).toEqual({ effort: "minimal" });
	});

	it("leaves reasoning effort to the model's default elsewhere", async () => {
		const fetchMock = stubResponses();

		await openrouter.run("deepseek", "prompt", { webSearch: true, version: "deepseek/deepseek-v3.2" });

		expect(sentBody(fetchMock).reasoning).toBeUndefined();
	});

	it("stores an answer cut off at the output cap, with a warning", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		stubResponses({ ...answer, status: "incomplete", incomplete_details: { reason: "max_output_tokens" } });

		const result = await openrouter.run("claude", "prompt", { webSearch: true, version: "anthropic/claude-haiku-5.5" });

		expect(warn).toHaveBeenCalledWith(expect.stringContaining("hit the output cap"));
		expect(stored(result).textContent).toBe("Acme leads.");
	});

	it.each(["content_filter", "reasoning_deadline_exceeded"])(
		"rejects a partial response stopped by %s",
		async (reason) => {
			stubResponses({ ...answer, status: "incomplete", incomplete_details: { reason } });

			await expect(openrouter.run("chatgpt", "prompt", { version: "openai/gpt-5-mini" })).rejects.toThrow(reason);
		},
	);

	it("keeps an explicit model refusal without judging the filtered partial answer", async () => {
		const refusal = { ...message, content: [{ type: "refusal", refusal: "I cannot help with that." }] };
		stubResponses({
			status: "incomplete",
			incomplete_details: { reason: "content_filter" },
			output: [message, refusal, search("crm pricing")],
		});

		const result = await openrouter.run("claude", "prompt", { webSearch: true, version: "anthropic/claude-haiku-5.5" });

		expect(stored(result)).toEqual({ textContent: "I cannot help with that.", citations: [] });
		expect(result.webQueries).toEqual(["crm pricing"]);
	});

	it("rejects a response cut off after commentary", async () => {
		stubResponses({
			status: "incomplete",
			incomplete_details: { reason: "max_output_tokens" },
			output: [{ ...message, phase: "commentary" }],
		});

		await expect(openrouter.run("chatgpt", "prompt", { version: "openai/gpt-5-mini" })).rejects.toThrow(
			"returned no answer",
		);
	});

	it("surfaces the HTTP status and typed provider error without the raw response", async () => {
		stubResponses({ error_type: "permission_denied", error: { code: 403, message: "private request details" } }, 403);

		const result = openrouter.run("chatgpt", "prompt", { version: "openai/gpt-5-mini" });
		await expect(result).rejects.toThrow(/403.*permission_denied/);
		await expect(result).rejects.not.toThrow("private request details");
	});

	it("fails instead of storing a blank run when the response failed or holds no answer", async () => {
		stubResponses({ status: "failed", output: [message], error: { code: "server_error", message: "upstream error" } });
		await expect(
			openrouter.run("claude", "prompt", { webSearch: true, version: "anthropic/claude-haiku-5.5" }),
		).rejects.toThrow("server_error");

		stubResponses({ ...answer, output: [search("best crm 2026")] });
		await expect(
			openrouter.run("claude", "prompt", { webSearch: true, version: "anthropic/claude-haiku-5.5" }),
		).rejects.toThrow("returned no answer");
	});
});

it("replays answers and citations saved from OpenRouter Chat Completions", () => {
	const payload = {
		choices: [
			{
				message: {
					content: "Acme leads.",
					annotations: [
						{ type: "url_citation", url_citation: { url: "https://example.com/review", title: "Review" } },
						{ type: "url_citation", url: "https://example.com/pricing", title: "Pricing" },
					],
				},
			},
		],
	};
	const { textContent, citations } = extractRun(payload, "openrouter");
	expect(textContent).toBe("Acme leads.");
	expect(citations.map((c) => c.url)).toEqual(["https://example.com/review", "https://example.com/pricing"]);
});

describe("openrouter structured research", () => {
	it("searches with Anthropic's native web search on the one host that enforces the schema", async () => {
		const fetchMock = stubResponses({ choices: [{ message: { content: JSON.stringify({ name: "Acme" }) } }] });

		const result = await openrouter.runStructuredResearch!({
			prompt: "research",
			schema: z.object({ name: z.string() }),
		});

		expect(result.object).toEqual({ name: "Acme" });
		expect(fetchMock.mock.calls[0][0]).toBe("https://openrouter.ai/api/v1/chat/completions");
		const body = sentBody(fetchMock);
		expect(body.tools).toEqual([{ type: "openrouter:web_search", parameters: { engine: "native" } }]);
		expect(body.provider).toEqual({ only: ["anthropic"] });
		expect(body.plugins).toBeUndefined();
	});

	it("doesn't search when research doesn't need the web", async () => {
		const fetchMock = stubResponses({ choices: [{ message: { content: JSON.stringify({ name: "Acme" }) } }] });

		await openrouter.runStructuredResearch!({
			prompt: "summarize",
			schema: z.object({ name: z.string() }),
			webSearch: false,
		});

		const body = sentBody(fetchMock);
		expect(body.tools).toBeUndefined();
		expect(body.provider).toBeUndefined();
	});
});
