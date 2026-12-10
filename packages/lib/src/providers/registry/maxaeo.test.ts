import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { extractRun } from "../../text-extraction";
import { maxaeo } from "./maxaeo";

/** What a run stores: extraction reads the payload, so a provider is right only if its payload yields this. */
const stored = (result: { rawOutput: unknown }) => extractRun(result.rawOutput, "maxaeo");

const BASE = "https://maxaeo.ai/geoapi/geodata/developer";

// A succeeded Perplexity task, trimmed: one cited reference, one the platform
// found but didn't cite, one that doesn't say, and one with a platform-internal id
// instead of a URL. `result_json` repeats `raw_result` and shouldn't be stored.
const SUCCEEDED_TASK = {
	task_id: "task_1",
	platform: "perplexity",
	query: "best mechanical keyboards for programmers",
	status: "succeeded",
	answer: "For programming, the **Keychron Q1** is a common pick.[1]",
	result_json: '{"rawContent":"…"}',
	credits: 3,
	raw_result: {
		success: true,
		rawContent: "For programming, the **Keychron Q1** is a common pick.[1]",
		references: [
			{
				rank: 1,
				title: "Best keyboards for programmers",
				url: "https://www.rtings.com/keyboard/best/programming",
				cited: true,
			},
			{ rank: 2, title: "Keyboard forum thread", url: "https://www.reddit.com/r/MechanicalKeyboards/1", cited: false },
			{ rank: 3, source: "The Verge", url: "https://www.theverge.com/keyboards" },
			{ rank: 4, title: "In-app note", url: "note_7a1c" },
		],
		agentSteps: [
			{ type: "thinking", content: "…" },
			{ type: "search", name: "web", queries: ["best mechanical keyboard programming 2026", ""] },
		],
	},
};

function reply(ent: unknown, ret = 1, msg?: string): Response {
	// MaxAEO reports business errors as HTTP 200 with ret != 1, sometimes as text/plain.
	return new Response(JSON.stringify(ret === 1 ? { ret, data: { ent } } : { ret, msg }), {
		status: 200,
		headers: { "Content-Type": "text/plain" },
	});
}

const body = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string);

beforeEach(() => {
	vi.stubEnv("MAXAEO_API_KEY", "gdev_test");
});

afterEach(() => {
	vi.clearAllMocks();
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

describe("maxaeo provider", () => {
	it("submits a task, polls it, and returns the answer with cited sources", async () => {
		vi.useFakeTimers();
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(reply({ task_id: "task_1", status: "queued" }))
			.mockResolvedValueOnce(reply({ task_id: "task_1", status: "running" }))
			.mockResolvedValueOnce(reply(SUCCEEDED_TASK));
		vi.stubGlobal("fetch", fetchMock);

		const promise = maxaeo.run("perplexity", "best mechanical keyboards for programmers");
		await vi.runAllTimersAsync();
		const result = await promise;

		expect(fetchMock).toHaveBeenCalledTimes(3);
		expect(fetchMock.mock.calls[0][0]).toBe(`${BASE}/task/submit`);
		expect(fetchMock.mock.calls[0][1]).toMatchObject({
			method: "POST",
			headers: { Authorization: "Bearer gdev_test", "Content-Type": "application/json" },
		});
		expect(body(fetchMock.mock.calls[0])).toEqual({
			platform: "perplexity",
			query: "best mechanical keyboards for programmers",
			priority: 2,
		});
		expect(fetchMock.mock.calls[1][0]).toBe(`${BASE}/task/get`);
		expect(body(fetchMock.mock.calls[1])).toEqual({ task_id: "task_1" });

		expect(stored(result).textContent).toContain("**Keychron Q1**");
		// Cited, plus the one whose platform doesn't say; not the uncited one or the internal id.
		expect(stored(result).citations.map((c) => c.domain)).toEqual(["rtings.com", "theverge.com"]);
		expect(stored(result).citations[1].title).toBe("The Verge");
		expect(result.webQueries).toEqual(["best mechanical keyboard programming 2026"]);
		expect(result.rawOutput).not.toHaveProperty("result_json");
	});

	it("falls back to the sources panel when the platform marks nothing as cited", async () => {
		vi.useFakeTimers();
		const task = {
			...SUCCEEDED_TASK,
			platform: "doubao",
			raw_result: {
				rawContent: "国内常用的 AI 可见度监测工具有……",
				references: [
					{ rank: 1, title: "AI 可见度工具对比", url: "https://www.ithome.com/0/1.htm", cited: false },
					{ rank: 2, title: "GEO 工具推荐", url: "https://zhuanlan.zhihu.com/p/2", cited: false },
				],
			},
		};
		vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(reply(task)));

		const promise = maxaeo.run("doubao", "有哪些 AI 可见度监测工具");
		await vi.runAllTimersAsync();
		const result = await promise;

		expect(stored(result).citations.map((c) => c.domain)).toEqual(["ithome.com", "zhuanlan.zhihu.com"]);
	});

	it("maps Elmo's qwen onto MaxAEO's qianwen platform", async () => {
		vi.useFakeTimers();
		const fetchMock = vi.fn().mockResolvedValueOnce(reply({ ...SUCCEEDED_TASK, platform: "qianwen" }));
		vi.stubGlobal("fetch", fetchMock);

		const promise = maxaeo.run("qwen", "最好用的机械键盘");
		await vi.runAllTimersAsync();
		await promise;

		expect(body(fetchMock.mock.calls[0]).platform).toBe("qianwen");
	});

	it("marks queries unavailable when citations prove a search the platform didn't report", async () => {
		vi.useFakeTimers();
		const task = { ...SUCCEEDED_TASK, raw_result: { ...SUCCEEDED_TASK.raw_result, agentSteps: undefined } };
		vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(reply(task)));

		const promise = maxaeo.run("doubao", "机械键盘推荐");
		await vi.runAllTimersAsync();
		const result = await promise;

		expect(result.webQueries).toEqual(["unavailable"]);
	});

	it("fails a task that settles on failed, with its error code and English message", async () => {
		vi.useFakeTimers();
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(reply({ task_id: "task_2", status: "queued" }))
			.mockResolvedValueOnce(
				reply({
					task_id: "task_2",
					status: "failed",
					error_code: "crawl_failed",
					error_message: '{"zh":"平台没有返回有效回答","en":"The platform returned no valid answer"}',
				}),
			);
		vi.stubGlobal("fetch", fetchMock);

		const promise = maxaeo.run("chatgpt", "q");
		const assertion = expect(promise).rejects.toThrow(
			/task_2 failed.*crawl_failed: The platform returned no valid answer/,
		);
		await vi.runAllTimersAsync();
		await assertion;
	});

	it("surfaces request errors reported through ret", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValueOnce(reply(null, 1023, '{"zh":"点数不足","en":"Insufficient credits"}')),
		);

		await expect(maxaeo.run("chatgpt", "q")).rejects.toThrow(/ret 1023: Insufficient credits/);
	});

	it("backs off and retries when the account is at its concurrency limit", async () => {
		vi.useFakeTimers();
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(reply(null, 1024, '{"en":"Too many tasks"}'))
			.mockResolvedValueOnce(reply(SUCCEEDED_TASK));
		vi.stubGlobal("fetch", fetchMock);

		const promise = maxaeo.run("perplexity", "q");
		await vi.runAllTimersAsync();
		await promise;

		expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([`${BASE}/task/submit`, `${BASE}/task/submit`]);
	});

	it("recovers a task whose submit response was lost instead of paying for it twice", async () => {
		vi.useFakeTimers();
		const fetchMock = vi
			.fn()
			.mockRejectedValueOnce(new TypeError("fetch failed"))
			.mockResolvedValueOnce(
				reply({
					items: [{ task_id: "task_3", query: "best mechanical keyboards for programmers", status: "running" }],
				}),
			)
			.mockResolvedValueOnce(reply({ ...SUCCEEDED_TASK, task_id: "task_3" }));
		vi.stubGlobal("fetch", fetchMock);

		const promise = maxaeo.run("perplexity", "best mechanical keyboards for programmers");
		await vi.runAllTimersAsync();
		await promise;

		expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
			`${BASE}/task/submit`,
			`${BASE}/task/key/list`,
			`${BASE}/task/get`,
		]);
		expect(body(fetchMock.mock.calls[1])).toMatchObject({
			platform: "perplexity",
			keyword: "best mechanical keyboards for programmers",
		});
		expect(body(fetchMock.mock.calls[2])).toEqual({ task_id: "task_3" });
	});

	it("submits again only after confirming a lost submit created nothing", async () => {
		vi.useFakeTimers();
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(new Response("Bad Gateway", { status: 502 }))
			.mockResolvedValueOnce(reply({ items: [] }))
			.mockResolvedValueOnce(reply(SUCCEEDED_TASK));
		vi.stubGlobal("fetch", fetchMock);

		const promise = maxaeo.run("perplexity", "best mechanical keyboards for programmers");
		await vi.runAllTimersAsync();
		await promise;

		expect(fetchMock.mock.calls.map((call) => call[0])).toEqual([
			`${BASE}/task/submit`,
			`${BASE}/task/key/list`,
			`${BASE}/task/submit`,
		]);
	});

	it("doesn't retry a submit that was rejected outright", async () => {
		const fetchMock = vi.fn().mockResolvedValueOnce(new Response("Not Found", { status: 404 }));
		vi.stubGlobal("fetch", fetchMock);

		await expect(maxaeo.run("chatgpt", "q")).rejects.toThrow(/404/);
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("validates targets", () => {
		const config = (model: string, webSearch: boolean) => ({ model, provider: "maxaeo", webSearch });
		for (const model of ["chatgpt", "perplexity", "google-ai-mode", "deepseek", "qwen", "doubao", "yuanbao"]) {
			expect(maxaeo.validateTarget?.(config(model, true))).toBeNull();
		}
		expect(maxaeo.validateTarget?.(config("chatgpt", false))).toMatch(/requires :online/);
		expect(maxaeo.validateTarget?.(config("bing-ai-mode", true))).toMatch(/does not support/);
	});

	it("is configured only with an API key", () => {
		expect(maxaeo.isConfigured()).toBe(true);
		vi.stubEnv("MAXAEO_API_KEY", "");
		expect(maxaeo.isConfigured()).toBe(false);
	});
});
