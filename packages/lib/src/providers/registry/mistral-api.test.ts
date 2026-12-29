import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { API_PROVIDER_MAX_OUTPUT_TOKENS } from "../config";
import { mistralApi } from "./mistral-api";

const CAP = API_PROVIDER_MAX_OUTPUT_TOKENS["mistral-api"];

function stubFetch(json: unknown) {
	const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => json });
	vi.stubGlobal("fetch", fetchMock);
	return fetchMock;
}

function sentBody(fetchMock: ReturnType<typeof vi.fn>): Record<string, unknown> {
	const [, init] = fetchMock.mock.calls[0];
	return JSON.parse((init as RequestInit).body as string);
}

function calledUrl(fetchMock: ReturnType<typeof vi.fn>): string {
	return fetchMock.mock.calls[0][0] as string;
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("mistral-api run", () => {
	it("asks Mistral not to keep tracked prompts or research conversations", async () => {
		const runFetch = stubFetch({ outputs: [] });
		await mistralApi.run("mistral", "prompt", { webSearch: true });
		expect(sentBody(runFetch).store).toBe(false);

		const researchFetch = stubFetch({
			outputs: [{ type: "message.output", content: [{ type: "text", text: "{}" }] }],
		});
		await mistralApi.runStructuredResearch!({ prompt: "prompt", schema: z.object({}) });
		expect(sentBody(researchFetch).store).toBe(false);
	});

	it("caps output tokens and keeps the web_search tool on the web path", async () => {
		const fetchMock = stubFetch({ model: "mistral-medium-latest", outputs: [] });

		await mistralApi.run("mistral", "prompt", { webSearch: true, version: "mistral-medium-latest" });

		expect(calledUrl(fetchMock)).toContain("/v1/conversations");
		const body = sentBody(fetchMock);
		expect(body.tools).toEqual([{ type: "web_search" }]);
		expect(body.completion_args).toEqual({ max_tokens: CAP });
	});

	it("caps output tokens on the non-web chat-completions path", async () => {
		const fetchMock = stubFetch({ model: "mistral-medium-latest", choices: [{ message: { content: "answer" } }] });

		await mistralApi.run("mistral", "prompt", { webSearch: false, version: "mistral-medium-latest" });

		expect(calledUrl(fetchMock)).toContain("/v1/chat/completions");
		expect(sentBody(fetchMock).max_tokens).toBe(CAP);
	});
});

describe("mistral-api structured research", () => {
	const schema = z.object({ summary: z.string() });

	it("parses JSON that a citation splits in the middle of a string", async () => {
		stubFetch({
			model: "mistral-large-latest",
			outputs: [
				{ type: "tool.execution", name: "web_search", arguments: "{}" },
				{
					type: "message.output",
					content: [
						{ type: "text", text: '{"summary":"Fast' },
						{ type: "tool_reference", tool: "web_search", title: "Source", url: "https://example.com" },
						{ type: "text", text: ' and cheap"}' },
					],
				},
			],
		});

		const { object } = await mistralApi.runStructuredResearch!({ prompt: "prompt", schema });

		expect(object).toEqual({ summary: "Fast and cheap" });
	});

	it("parses JSON returned as a plain string", async () => {
		stubFetch({ outputs: [{ type: "message.output", content: '{"summary":"Fast"}' }] });

		const { object } = await mistralApi.runStructuredResearch!({ prompt: "prompt", schema });

		expect(object).toEqual({ summary: "Fast" });
	});
});
