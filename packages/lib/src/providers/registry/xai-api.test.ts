import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { WEB_QUERIES_UNAVAILABLE } from "../../constants";
import { API_PROVIDER_MAX_OUTPUT_TOKENS } from "../config";
import { xaiApi } from "./xai-api";

const CAP = API_PROVIDER_MAX_OUTPUT_TOKENS["xai-api"];

function stubFetch(json: unknown, init: { ok?: boolean; status?: number } = {}) {
	const fetchMock = vi.fn().mockResolvedValue({
		ok: init.ok ?? true,
		status: init.status ?? 200,
		json: async () => json,
		text: async () => JSON.stringify(json),
	});
	vi.stubGlobal("fetch", fetchMock);
	return fetchMock;
}

function sentBody(fetchMock: ReturnType<typeof vi.fn>): Record<string, any> {
	const [, init] = fetchMock.mock.calls[0];
	return JSON.parse((init as RequestInit).body as string);
}

function calledUrl(fetchMock: ReturnType<typeof vi.fn>): string {
	return fetchMock.mock.calls[0][0] as string;
}

function answerResponse(overrides: Record<string, unknown> = {}) {
	return {
		model: "grok-4.7",
		status: "completed",
		output: [{ type: "message", content: [{ type: "output_text", text: "answer" }] }],
		citations: [],
		...overrides,
	};
}

beforeEach(() => {
	vi.stubEnv("XAI_API_KEY", "xai-test-key");
	vi.stubEnv("XAI_BASE_URL", "");
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
});

describe("xai-api run", () => {
	it("asks the pinned Grok model without search, under the output cap", async () => {
		const fetchMock = stubFetch(answerResponse());

		const result = await xaiApi.run("grok", "best running shoes?", { webSearch: false, version: "grok-4.7" });

		expect(calledUrl(fetchMock)).toBe("https://api.grok.com/v1/responses");
		const [, init] = fetchMock.mock.calls[0];
		expect((init as RequestInit).headers).toMatchObject({ Authorization: "Bearer xai-test-key" });
		const body = sentBody(fetchMock);
		expect(body.model).toBe("grok-4.7");
		expect(body.input).toEqual([{ role: "user", content: "best running shoes?" }]);
		expect(body.max_output_tokens).toBe(CAP);
		expect(body.tools).toBeUndefined();
		expect(result).toMatchObject({ webQueries: [], modelVersion: "grok-4.7" });
	});

	it("turns on web search and marks the unreported query when the answer cites pages", async () => {
		const fetchMock = stubFetch(answerResponse({ citations: ["https://example.com/a"] }));

		const result = await xaiApi.run("grok", "best running shoes?", { webSearch: true, version: "grok-4.7" });

		expect(sentBody(fetchMock).tools).toEqual([{ type: "web_search" }]);
		expect(result.webQueries).toEqual([WEB_QUERIES_UNAVAILABLE]);
	});

	it("leaves web queries empty when search ran but nothing was cited", async () => {
		stubFetch(answerResponse());

		const result = await xaiApi.run("grok", "best running shoes?", { webSearch: true, version: "grok-4.7" });

		expect(result.webQueries).toEqual([]);
	});

	it("passes the country through as an approximate location for localized search", async () => {
		const fetchMock = stubFetch(answerResponse());

		await xaiApi.run("grok", "best running shoes?", { webSearch: true, version: "grok-4.7", country: "GB" });

		expect(sentBody(fetchMock).tools).toEqual([
			{ type: "web_search", user_location: { type: "approximate", country: "GB" } },
		]);
	});

	it("logs a warning when the response stops on the output cap", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		stubFetch(answerResponse({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" } }));

		await xaiApi.run("grok", "best running shoes?", { webSearch: false, version: "grok-4.7" });

		expect(warn).toHaveBeenCalledWith(expect.stringContaining("hit the output cap"));
		warn.mockRestore();
	});

	it("keeps the whole response so replay can re-derive the answer", async () => {
		const payload = answerResponse({ citations: ["https://example.com/a"] });
		stubFetch(payload);

		const result = await xaiApi.run("grok", "q", { webSearch: true, version: "grok-4.7" });

		expect(result.rawOutput).toEqual(payload);
	});

	it("surfaces the API error text", async () => {
		stubFetch({ error: "bad key" }, { ok: false, status: 401 });

		await expect(xaiApi.run("grok", "q", { webSearch: false, version: "grok-4.7" })).rejects.toThrow(
			/xAI API error \(401\)/,
		);
	});
});

describe("xai-api configuration", () => {
	it("is configured only with a key", () => {
		expect(xaiApi.isConfigured()).toBe(true);
		vi.stubEnv("XAI_API_KEY", "");
		expect(xaiApi.isConfigured()).toBe(false);
	});

	it("honours XAI_BASE_URL", async () => {
		vi.stubEnv("XAI_BASE_URL", "https://api.eu.grok.com/v1/");
		const fetchMock = stubFetch(answerResponse());

		await xaiApi.run("grok", "q", { webSearch: false, version: "grok-4.7" });

		expect(calledUrl(fetchMock)).toBe("https://api.eu.grok.com/v1/responses");
	});

	it("treats a search target as localized and a plain one as not", () => {
		const base = { model: "grok", provider: "xai-api", version: "grok-4.7" };
		expect(xaiApi.localizes?.({ ...base, webSearch: true }, "GB")).toBe(true);
		expect(xaiApi.localizes?.({ ...base, webSearch: false }, "GB")).toBe(false);
	});
});

describe("xai-api structured research", () => {
	const schema = z.object({ summary: z.string() });

	it("asks for a json_schema reply with search on by default", async () => {
		const fetchMock = stubFetch(
			answerResponse({
				output: [{ type: "message", content: [{ type: "output_text", text: '{"summary":"ok"}' }] }],
			}),
		);

		const result = await xaiApi.runStructuredResearch?.({ prompt: "summarise", schema });

		const body = sentBody(fetchMock);
		expect(body.model).toBe("grok-4.7");
		expect(body.text).toMatchObject({ format: { type: "json_schema", name: "result" } });
		expect(body.tools).toEqual([{ type: "web_search" }]);
		expect(result?.object).toEqual({ summary: "ok" });
	});

	it("leaves the search tool off for a pure completion", async () => {
		const fetchMock = stubFetch(
			answerResponse({
				output: [{ type: "message", content: [{ type: "output_text", text: '{"summary":"ok"}' }] }],
			}),
		);

		await xaiApi.runStructuredResearch?.({ prompt: "summarise", schema, webSearch: false });

		expect(sentBody(fetchMock).tools).toBeUndefined();
	});
});
