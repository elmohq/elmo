import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { extractRun } from "../../text-extraction";
import { API_PROVIDER_MAX_OUTPUT_TOKENS } from "../config";
import { openrouter } from "./openrouter";

/** What a run stores: extraction reads the payload, so a provider is right only if its payload yields this. */
const stored = (result: { rawOutput: unknown }) => extractRun(result.rawOutput, "openrouter");

function stubFetch(overrides: Record<string, unknown> = {}) {
	const fetchMock = vi.fn().mockResolvedValue({
		ok: true,
		json: async () => ({
			model: "openai/gpt-5-mini-2025-08-07",
			choices: [{ message: { content: "answer" } }],
			...overrides,
		}),
	});
	vi.stubGlobal("fetch", fetchMock);
	return fetchMock;
}

function sentBody(fetchMock: ReturnType<typeof vi.fn>): Record<string, unknown> {
	const [, init] = fetchMock.mock.calls[0];
	return JSON.parse((init as RequestInit).body as string);
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("openrouter run without web search", () => {
	it("asks Chat Completions with capped output and no search tool", async () => {
		const fetchMock = stubFetch();

		await openrouter.run("chatgpt", "prompt", { webSearch: false, version: "openai/gpt-5-mini" });

		const [url] = fetchMock.mock.calls[0];
		expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
		const body = sentBody(fetchMock);
		expect(body.max_tokens).toBe(API_PROVIDER_MAX_OUTPUT_TOKENS.openrouter);
		expect(body.model).toBe("openai/gpt-5-mini");
		expect(body.tools).toBeUndefined();
		expect(body.messages).toEqual([{ role: "user", content: "prompt" }]);
	});

	it("leaves Perplexity, which searches on every request, on Chat Completions without a search tool", async () => {
		const fetchMock = stubFetch({
			choices: [
				{
					message: {
						content: "Acme leads.",
						annotations: [
							{ type: "url_citation", url_citation: { url: "https://example.com/review", title: "Review" } },
						],
					},
				},
			],
		});

		const result = await openrouter.run("perplexity", "prompt", { webSearch: true, version: "perplexity/sonar" });

		const [url] = fetchMock.mock.calls[0];
		expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
		expect(sentBody(fetchMock).tools).toBeUndefined();
		expect(stored(result).textContent).toBe("Acme leads.");
		expect(stored(result).citations.map((citation) => citation.url)).toEqual(["https://example.com/review"]);
		expect(result.webQueries).toEqual(["unavailable"]);
	});

	it("logs a warning when the response stops on the output cap", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		stubFetch({ choices: [{ message: { content: "clipped" }, finish_reason: "length" }] });

		const result = await openrouter.run("chatgpt", "prompt", { webSearch: false, version: "openai/gpt-5-mini" });

		expect(warn).toHaveBeenCalledWith(expect.stringContaining("hit the output cap"));
		// Logged, never thrown — the partial answer still flows through.
		expect(stored(result).textContent).toBe("clipped");
	});
});

describe("openrouter run with web search", () => {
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

	function stubResponses(response: Record<string, unknown> = answer) {
		const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => response });
		vi.stubGlobal("fetch", fetchMock);
		return fetchMock;
	}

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

		const result = await openrouter.run("claude", "prompt", { webSearch: true, version: "anthropic/claude-haiku-5.5" });

		expect(result.webQueries).toEqual(["best crm 2026", "acme crm review"]);
		expect(result.modelVersion).toBe("openai/gpt-5-mini-2025-08-07");
		expect(stored(result).textContent).toBe("Acme leads.");
		expect(stored(result).citations.map((citation) => citation.url)).toEqual(["https://example.com/review"]);
	});

	it("marks the queries unavailable when a search reports none", async () => {
		stubResponses({ ...answer, output: [search(null), message] });

		const result = await openrouter.run("grok", "prompt", { webSearch: true, version: "x-ai/grok-4.7" });

		expect(result.webQueries).toEqual(["unavailable"]);
	});

	it("reports no queries when the model answers without searching or citing", async () => {
		stubResponses({ ...answer, output: [{ ...message, content: [{ ...message.content[0], annotations: [] }] }] });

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

	it("fails instead of storing a blank run when the response failed or holds no answer", async () => {
		stubResponses({ status: "failed", output: [], error: { message: "upstream error" } });
		await expect(
			openrouter.run("claude", "prompt", { webSearch: true, version: "anthropic/claude-haiku-5.5" }),
		).rejects.toThrow("upstream error");

		stubResponses({ ...answer, status: "incomplete", output: [search("best crm 2026")] });
		await expect(
			openrouter.run("claude", "prompt", { webSearch: true, version: "anthropic/claude-haiku-5.5" }),
		).rejects.toThrow("returned no answer");
	});
});

describe("openrouter structured research", () => {
	it("searches with Anthropic's native web search on the one host that enforces the schema", async () => {
		const fetchMock = stubFetch({ choices: [{ message: { content: JSON.stringify({ name: "Acme" }) } }] });

		const result = await openrouter.runStructuredResearch!({
			prompt: "research",
			schema: z.object({ name: z.string() }),
		});

		expect(result.object).toEqual({ name: "Acme" });
		const body = sentBody(fetchMock);
		expect(body.tools).toEqual([{ type: "openrouter:web_search", parameters: { engine: "native" } }]);
		expect(body.provider).toEqual({ only: ["anthropic"] });
		expect(body.plugins).toBeUndefined();
	});

	it("doesn't search when research doesn't need the web", async () => {
		const fetchMock = stubFetch({ choices: [{ message: { content: JSON.stringify({ name: "Acme" }) } }] });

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
