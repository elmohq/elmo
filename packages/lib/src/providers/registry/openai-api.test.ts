import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { extractRun } from "../../text-extraction";
import { API_PROVIDER_MAX_OUTPUT_TOKENS, OPENAI_WEB_SEARCH_MAX_TOOL_CALLS } from "../config";

const aiMock = vi.hoisted(() => ({ generateText: vi.fn() }));

vi.mock("ai", () => ({
	generateText: aiMock.generateText,
	Output: { object: vi.fn() },
}));

import { openaiApi } from "./openai-api";

/** What a run stores: extraction reads the payload, so a provider is right only if its payload yields this. */
const stored = (result: { rawOutput: unknown }) => extractRun(result.rawOutput, "openai-api");

const CAP = API_PROVIDER_MAX_OUTPUT_TOKENS["openai-api"];

/** `sources` and `content` are non-optional on a real generateText result. */
function generated(over: Record<string, any> = {}) {
	return { text: "answer", sources: [], content: [], ...over };
}

beforeEach(() => {
	aiMock.generateText.mockResolvedValue(generated());
});

afterEach(() => {
	vi.clearAllMocks();
	vi.restoreAllMocks();
});

function sentArgs(): Record<string, any> {
	return aiMock.generateText.mock.calls[0][0] as Record<string, any>;
}

describe("openai-api run", () => {
	it("caps output tokens and bounds web-search tool calls when webSearch is on", async () => {
		await openaiApi.run("chatgpt", "prompt", { webSearch: true, version: "gpt-5-mini" });

		const args = sentArgs();
		expect(args.maxOutputTokens).toBe(CAP);
		expect(args.toolChoice).toBe("auto");
		expect(args.tools).toHaveProperty("web_search");
		expect(args.providerOptions).toEqual({ openai: { maxToolCalls: OPENAI_WEB_SEARCH_MAX_TOOL_CALLS } });
	});

	it("caps output tokens and sends no tool-call budget when webSearch is off", async () => {
		await openaiApi.run("chatgpt", "prompt", { webSearch: false, version: "gpt-5-mini" });

		const args = sentArgs();
		expect(args.maxOutputTokens).toBe(CAP);
		expect(args.toolChoice).toBe("none");
		expect(args).not.toHaveProperty("tools");
		expect(args).not.toHaveProperty("providerOptions");
	});

	it("logs a warning when the response stops on the output cap", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		aiMock.generateText.mockResolvedValue(generated({ text: "clipped", finishReason: "length" }));

		await openaiApi.run("chatgpt", "prompt", { webSearch: false, version: "gpt-5-mini" });

		expect(warn).toHaveBeenCalledWith(expect.stringContaining("hit the output cap"));
	});
});

describe("openai-api citations", () => {
	it("keeps url sources and ignores document sources", async () => {
		aiMock.generateText.mockResolvedValue(
			generated({
				sources: [
					{ type: "source", sourceType: "url", id: "1", url: "https://example.com/a", title: "A" },
					{ type: "source", sourceType: "document", id: "2", mediaType: "application/pdf", title: "B" },
				],
			}),
		);

		const res = await openaiApi.run("chatgpt", "prompt", { webSearch: true, version: "gpt-5-mini" });

		expect(stored(res).citations).toEqual([
			{ url: "https://example.com/a", title: "A", domain: "example.com", citationIndex: 0 },
		]);
	});
});

describe("openai-api stored payload", () => {
	const body = {
		id: "resp_1",
		object: "response",
		output: [
			{ id: "rs_1", type: "reasoning", summary: [] },
			{
				id: "ws_1",
				type: "web_search_call",
				status: "completed",
				action: { type: "search", query: "elmo aeo", queries: ["elmo aeo", "elmo pricing"] },
			},
			{
				id: "msg_1",
				type: "message",
				content: [
					{
						type: "output_text",
						text: "answer",
						annotations: [{ type: "url_citation", url: "https://example.com/a", title: "A" }],
					},
				],
			},
		],
	};

	it("stores the payload the searches came from", async () => {
		aiMock.generateText.mockResolvedValue(generated({ response: { body } }));

		const res = await openaiApi.run("chatgpt", "prompt", { webSearch: true, version: "gpt-5-mini" });

		expect(res.rawOutput).toBe(body);
		expect(stored(res).textContent).toBe("answer");
		expect(stored(res).citations.map((c) => c.url)).toEqual(["https://example.com/a"]);
	});

	it("rebuilds an answer-and-citations payload when the SDK reports no body", async () => {
		aiMock.generateText.mockResolvedValue(
			generated({
				sources: [{ type: "source", sourceType: "url", id: "1", url: "https://example.com/a", title: "A" }],
			}),
		);

		const res = await openaiApi.run("chatgpt", "prompt", { webSearch: false, version: "gpt-5-mini" });

		expect(res.rawOutput).toEqual({
			output: [
				{
					type: "message",
					content: [
						{
							type: "output_text",
							text: "answer",
							annotations: [{ type: "url_citation", url: "https://example.com/a", title: "A" }],
						},
					],
				},
			],
		});
	});
});

describe("openai-api web queries", () => {
	function searchResult(action: Record<string, any>) {
		return generated({ content: [{ type: "tool-result", toolName: "web_search", output: { action } }] });
	}

	it("reports the query the provider-run search actually issued", async () => {
		aiMock.generateText.mockResolvedValue(searchResult({ type: "search", query: "elmo aeo" }));

		const res = await openaiApi.run("chatgpt", "prompt", { webSearch: true, version: "gpt-5-mini" });

		expect(res.webQueries).toEqual(["elmo aeo"]);
	});

	it("reports every query when the search fans out", async () => {
		aiMock.generateText.mockResolvedValue(searchResult({ type: "search", queries: ["one", "two"] }));

		const res = await openaiApi.run("chatgpt", "prompt", { webSearch: true, version: "gpt-5-mini" });

		expect(res.webQueries).toEqual(["one", "two"]);
	});

	it("reports nothing for non-search actions", async () => {
		aiMock.generateText.mockResolvedValue(searchResult({ type: "openPage", url: "https://example.com" }));

		const res = await openaiApi.run("chatgpt", "prompt", { webSearch: false, version: "gpt-5-mini" });

		expect(res.webQueries).toEqual([]);
	});
});

describe("openai-api endpoint", () => {
	const responsesBody = {
		id: "resp_1",
		object: "response",
		created_at: 1,
		model: "gpt-5-mini",
		output: [
			{
				id: "msg_1",
				type: "message",
				role: "assistant",
				status: "completed",
				content: [{ type: "output_text", text: "answer", annotations: [] }],
			},
		],
		usage: { input_tokens: 1, output_tokens: 1 },
	};

	/** Lets the real SDK build and send the request, so the URL it calls is observable. */
	async function requestedUrl(): Promise<string> {
		const fetchMock = vi
			.fn()
			.mockResolvedValue(
				new Response(JSON.stringify(responsesBody), { headers: { "Content-Type": "application/json" } }),
			);
		vi.stubGlobal("fetch", fetchMock);
		const actual = await vi.importActual<typeof import("ai")>("ai");
		aiMock.generateText.mockImplementation((args) => actual.generateText(args));

		await openaiApi.run("chatgpt", "prompt", { webSearch: false, version: "gpt-5-mini" });

		return String(fetchMock.mock.calls[0][0]);
	}

	beforeEach(() => {
		vi.stubEnv("OPENAI_API_KEY", "sk-test");
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
	});

	it("calls the OpenAI API when no base URL is set", async () => {
		vi.stubEnv("OPENAI_BASE_URL", undefined);

		expect(await requestedUrl()).toBe("https://api.openai.com/v1/responses");
	});

	it("calls the OpenAI API when the base URL is left blank", async () => {
		vi.stubEnv("OPENAI_BASE_URL", " ");

		expect(await requestedUrl()).toBe("https://api.openai.com/v1/responses");
	});

	it("sends requests to an OpenAI-compatible endpoint", async () => {
		vi.stubEnv("OPENAI_BASE_URL", " https://gateway.example.com/v1/ ");

		expect(await requestedUrl()).toBe("https://gateway.example.com/v1/responses");
	});
});

describe("openai-api markets", () => {
	it("tells the search tool which country the prompt is asked from", async () => {
		await openaiApi.run("chatgpt", "prompt", {
			webSearch: true,
			version: "gpt-5-mini",
			country: "JP",
		});

		expect(sentArgs().tools.web_search.args.userLocation).toEqual({ type: "approximate", country: "JP" });
	});

	it("has nothing to localize without web search", () => {
		expect(openaiApi.localizes?.({ model: "chatgpt", provider: "openai-api", webSearch: false }, "JP")).toBe(false);
	});
});
