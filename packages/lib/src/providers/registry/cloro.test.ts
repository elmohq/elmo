import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { extractRun } from "../../text-extraction";
import { UnbilledProviderError } from "../types";
import { cloro } from "./cloro";

/** What a run stores: extraction reads the payload, so a provider is right only if its payload yields this. */
const stored = (result: { rawOutput: unknown }) => extractRun(result.rawOutput, "cloro");

// A completed ChatGPT task `response`: the answer text plus the two source
// arrays (the `sources` reference panel and the inline `citationPills`), which
// overlap on one URL to exercise de-duplication.
const CHATGPT_RESPONSE = {
	text: "The Sonos Era 300 is a well-reviewed speaker released recently.",
	markdown:
		"The **Sonos Era 300** is a well-reviewed speaker released recently. ([Sonos Era 300 review](https://www.whathifi.com/reviews/sonos-era-300))",
	model: "gpt-5-3-mini",
	sources: [{ position: 1, url: "https://www.whathifi.com/reviews/sonos-era-300", label: "Sonos Era 300 review" }],
	citationPills: [
		{
			citationPillId: 1,
			url: "https://www.whathifi.com/reviews/sonos-era-300",
			label: "Sonos Era 300 review",
			domain: "whathifi.com",
			position: 1,
		},
		{
			citationPillId: 2,
			url: "https://www.techradar.com/best-speakers",
			label: "Best speakers 2026",
			domain: "techradar.com",
			position: 2,
		},
	],
	searchQueries: ["recent speaker reviews"],
};

const AI_OVERVIEW_RESPONSE = {
	aioverview: {
		text: "The best running shoes for beginners include the Brooks Ghost and Nike Pegasus.",
		markdown: "The best running shoes for beginners include the **Brooks Ghost** and Nike Pegasus.",
		sources: [{ position: 1, url: "https://www.runnersworld.com/best-beginner-shoes", label: "Best beginner shoes" }],
		citationPills: [
			{
				citationPillId: 1,
				url: "https://www.runnersworld.com/best-beginner-shoes",
				label: "Best beginner shoes",
				domain: "runnersworld.com",
				position: 1,
			},
		],
	},
};

// `relatedLinks` is what Google offers alongside the overview, not what it drew
// on — here a Shopping deep link, which is still not a source for the answer.
const AI_OVERVIEW_WITH_RELATED_LINKS = {
	aioverview: {
		text: "The Audioengine A2+ is a well-reviewed compact desktop speaker system.",
		sources: [{ position: 1, url: "https://www.wired.com/best-computer-speakers", label: "Best computer speakers" }],
		relatedLinks: [
			{
				citationPillId: 1,
				url: "https://www.google.com/search?q=product&prds=pvt:hg,productid:15072490242561411628",
				label: "Audioengine A2+ Bluetooth Speaker",
			},
		],
	},
};

// AI Mode files the same kind of Shopping link under `sources`, alongside pages.
const AI_MODE_RESPONSE = {
	text: "The Bose SoundLink Flex is a well-reviewed portable speaker.",
	sources: [
		{ position: 1, url: "https://www.cnet.com/best-bluetooth-speaker", label: "Best Bluetooth speakers" },
		{
			position: 2,
			url: "https://www.google.com/search?q=product&prds=pvt:hg,productid:12633455567724893623&ibp=oshop",
			label: "Bose SoundLink Flex Portable Bluetooth Speaker",
		},
	],
};

function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}

beforeEach(() => {
	vi.stubEnv("CLORO_API_KEY", "test-key");
});

afterEach(() => {
	vi.clearAllMocks();
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

describe("cloro provider", () => {
	it("submits an async task, polls it, and returns the parsed answer", async () => {
		vi.useFakeTimers();
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(jsonResponse({ success: true, task: { id: "task-1", status: "QUEUED" } }))
			.mockResolvedValueOnce(jsonResponse({ task: { id: "task-1", status: "PROCESSING" } }))
			.mockResolvedValueOnce(jsonResponse({ task: { id: "task-1", status: "COMPLETED" }, response: CHATGPT_RESPONSE }));
		vi.stubGlobal("fetch", fetchMock);

		const promise = cloro.run("chatgpt", "What is a well-reviewed speaker?");
		await vi.runAllTimersAsync();
		const result = await promise;

		expect(fetchMock).toHaveBeenCalledTimes(3);
		expect(fetchMock.mock.calls[0][0]).toBe("https://api.cloro.dev/v1/async/task");
		expect(fetchMock.mock.calls[0][1]).toMatchObject({
			method: "POST",
			headers: {
				Authorization: "Bearer test-key",
				"Content-Type": "application/json",
			},
		});
		expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
			deliverWithinMinutes: 60,
			taskType: "CHATGPT",
			payload: {
				prompt: "What is a well-reviewed speaker?",
				country: "US",
				include: { markdown: true, searchQueries: true },
				legacy: true,
			},
		});
		expect(fetchMock.mock.calls[1][0]).toBe("https://api.cloro.dev/v1/async/task/task-1");

		// The markdown the task asked for, not the flattened `text` beside it.
		expect(stored(result).textContent).toContain("**Sonos Era 300**");
		// whathifi appears in both `sources` and `citationPills`; techradar only in
		// the pills — so two distinct citations after de-duplication.
		expect(stored(result).citations).toHaveLength(2);
		expect(stored(result).citations.map((c) => c.domain)).toEqual(["whathifi.com", "techradar.com"]);
		expect(result.webQueries).toEqual(["recent speaker reviews"]);
		expect(result.modelVersion).toBe("gpt-5-3-mini");
	});

	it.each([7, 0, null])("reports only the final Cloro charge of %s credits", async (creditsCharged) => {
		vi.useFakeTimers();
		vi.stubGlobal(
			"fetch",
			vi
				.fn()
				.mockResolvedValueOnce(
					jsonResponse({ task: { id: "task-c", status: "QUEUED" }, credits: { creditsToCharge: 9 } }),
				)
				.mockResolvedValueOnce(
					jsonResponse({
						task: { id: "task-c", status: "COMPLETED" },
						credits: { creditsToCharge: 9, creditsCharged },
						response: CHATGPT_RESPONSE,
					}),
				),
		);

		const promise = cloro.run("chatgpt", "What is a well-reviewed speaker?");
		await vi.runAllTimersAsync();

		expect((await promise).billedCredits).toBe(creditsCharged ?? undefined);
	});

	it("leaves the charge unknown when the status lookup fails after submission", async () => {
		vi.useFakeTimers();
		vi.stubGlobal(
			"fetch",
			vi
				.fn()
				.mockResolvedValueOnce(jsonResponse({ task: { id: "task-c", status: "QUEUED" } }))
				.mockResolvedValueOnce(jsonResponse({ error: "access denied" }, 403)),
		);

		const promise = cloro.run("chatgpt", "What is a well-reviewed speaker?");
		const assertion = expect(promise).rejects.toThrow("Cloro task status request failed");
		await vi.runAllTimersAsync();
		await assertion;
		await expect(promise).rejects.not.toBeInstanceOf(UnbilledProviderError);
	});

	it("maps Google AI Overview onto the Google Search task and unwraps the overview", async () => {
		vi.useFakeTimers();
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(jsonResponse({ success: true, task: { id: "task-aio", status: "QUEUED" } }))
			.mockResolvedValueOnce(
				jsonResponse({ task: { id: "task-aio", status: "COMPLETED" }, response: AI_OVERVIEW_RESPONSE }),
			);
		vi.stubGlobal("fetch", fetchMock);

		const promise = cloro.run("google-ai-overview", "best running shoes for beginners");
		await vi.runAllTimersAsync();
		const result = await promise;

		expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
			deliverWithinMinutes: 60,
			taskType: "GOOGLE",
			payload: {
				query: "best running shoes for beginners",
				country: "US",
				include: { aioverview: { markdown: true } },
			},
		});
		// The markdown the task asked for, not the flattened `text` beside it.
		expect(stored(result).textContent).toContain("**Brooks Ghost**");
		expect(stored(result).citations).toHaveLength(1);
		expect(stored(result).citations[0].domain).toBe("runnersworld.com");
		// The overview exposes no query strings, but its citations prove a search ran.
		expect(result.webQueries).toEqual(["unavailable"]);
	});

	it("does not cite AI Overview's related links", async () => {
		vi.useFakeTimers();
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(jsonResponse({ success: true, task: { id: "task-rl", status: "QUEUED" } }))
			.mockResolvedValueOnce(
				jsonResponse({ task: { id: "task-rl", status: "COMPLETED" }, response: AI_OVERVIEW_WITH_RELATED_LINKS }),
			);
		vi.stubGlobal("fetch", fetchMock);

		const promise = cloro.run("google-ai-overview", "best desktop speakers");
		await vi.runAllTimersAsync();
		const result = await promise;

		expect(stored(result).citations.map((c) => c.domain)).toEqual(["wired.com"]);
	});

	it("keeps the Shopping link AI Mode files under sources", async () => {
		vi.useFakeTimers();
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(jsonResponse({ success: true, task: { id: "task-aim", status: "QUEUED" } }))
			.mockResolvedValueOnce(
				jsonResponse({ task: { id: "task-aim", status: "COMPLETED" }, response: AI_MODE_RESPONSE }),
			);
		vi.stubGlobal("fetch", fetchMock);

		const promise = cloro.run("google-ai-mode", "best portable speakers");
		await vi.runAllTimersAsync();
		const result = await promise;

		expect(stored(result).citations.map((c) => c.domain)).toEqual(["cnet.com", "google.com"]);
	});

	it("does not report Meta's search step labels as queries", async () => {
		vi.useFakeTimers();
		const response = {
			text: "HubSpot is cheaper to start with.",
			sources: [{ position: 1, url: "https://example.com/pricing", label: "Pricing" }],
			searchSteps: ["Comparing HubSpot Salesforce pricing"],
		};
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(jsonResponse({ success: true, task: { id: "task-meta", status: "QUEUED" } }))
			.mockResolvedValueOnce(jsonResponse({ task: { id: "task-meta", status: "COMPLETED" }, response }));
		vi.stubGlobal("fetch", fetchMock);

		const promise = cloro.run("meta", "Compare HubSpot vs Salesforce pricing");
		await vi.runAllTimersAsync();

		expect((await promise).webQueries).toEqual(["unavailable"]);
	});

	// Markdown is opt-in per task, and a surface left out of the request silently
	// downgrades to `text` — the same answer with its citations stripped.
	it.each([
		["chatgpt", "CHATGPT", { markdown: true, searchQueries: true }],
		["gemini", "GEMINI", { markdown: true }],
		["google-ai-mode", "AIMODE", { markdown: true }],
		["bing-ai-mode", "BING_AIMODE", { markdown: true }],
		["meta", "META_AI", { markdown: true }],
		// The overview is one section of a SERP response, so the flag rides inside
		// the block that asks for it rather than sitting at the top level.
		["google-ai-overview", "GOOGLE", { aioverview: { markdown: true } }],
	])("asks %s for markdown", async (model, taskType, include) => {
		vi.useFakeTimers();
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(jsonResponse({ success: true, task: { id: "task-md", status: "QUEUED" } }))
			.mockResolvedValueOnce(jsonResponse({ task: { id: "task-md", status: "COMPLETED" }, response: {} }));
		vi.stubGlobal("fetch", fetchMock);

		const promise = cloro.run(model, "best speakers");
		await vi.runAllTimersAsync();
		await promise;

		expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ taskType, payload: { include } });
	});

	it("keeps polling through transient and no-content status responses", async () => {
		vi.useFakeTimers();
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(jsonResponse({ success: true, task: { id: "task-2", status: "QUEUED" } }))
			.mockResolvedValueOnce(jsonResponse({ message: "temporary error" }, 500))
			.mockResolvedValueOnce(new Response(null, { status: 204 }))
			.mockResolvedValueOnce(jsonResponse({ task: { id: "task-2", status: "COMPLETED" }, response: CHATGPT_RESPONSE }));
		vi.stubGlobal("fetch", fetchMock);

		const promise = cloro.run("gemini", "What is a well-reviewed speaker?");
		await vi.runAllTimersAsync();
		const result = await promise;

		expect(fetchMock).toHaveBeenCalledTimes(4);
		expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
			deliverWithinMinutes: 60,
			taskType: "GEMINI",
			payload: { prompt: "What is a well-reviewed speaker?", country: "US", include: { markdown: true } },
		});
		expect(stored(result).textContent).toContain("Sonos Era 300");
	});

	it("fails a task whose status settles on FAILED", async () => {
		vi.useFakeTimers();
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(jsonResponse({ success: true, task: { id: "task-3", status: "QUEUED" } }))
			.mockResolvedValueOnce(
				jsonResponse({
					task: { id: "task-3", status: "FAILED" },
					response: { error: { code: "BLOCKED", message: "upstream blocked" } },
				}),
			);
		vi.stubGlobal("fetch", fetchMock);

		const promise = cloro.run("gemini", "What is a well-reviewed speaker?");
		const assertion = expect(promise).rejects.toThrow(
			'Cloro task task-3 failed ({"code":"BLOCKED","message":"upstream blocked"})',
		);
		await vi.runAllTimersAsync();
		await assertion;
		await expect(promise).rejects.toBeInstanceOf(UnbilledProviderError);
	});

	// Bing AI Mode answers some prompts with a list of results and no written
	// answer. That is what the visitor saw, so it is tracked like any other run.
	it("keeps a Bing AI Mode run that Bing answered with search results only", async () => {
		vi.useFakeTimers();
		const searchResults = {
			text: "Search results\n\nWhat Hi-Fi?\n\nSonos Era 300 review",
			markdown:
				"## Search results\n\nWhat Hi-Fi?\n\n[Sonos Era 300 review](https://www.whathifi.com/reviews/sonos-era-300)",
			sources: [{ position: 1, url: "https://www.whathifi.com/reviews/sonos-era-300", label: "Sonos Era 300 review" }],
			citationPills: [],
		};
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(jsonResponse({ success: true, task: { id: "task-bing", status: "QUEUED" } }))
			.mockResolvedValueOnce(jsonResponse({ task: { id: "task-bing", status: "COMPLETED" }, response: searchResults }));
		vi.stubGlobal("fetch", fetchMock);

		const promise = cloro.run("bing-ai-mode", "What is a well-reviewed speaker?");
		await vi.runAllTimersAsync();
		const result = await promise;

		expect(stored(result).textContent).toContain("Sonos Era 300 review");
		expect(stored(result).citations.map((c) => c.domain)).toEqual(["whathifi.com"]);
	});

	it("surfaces task submission errors", async () => {
		const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({ error: "Invalid or missing API key" }, 401));
		vi.stubGlobal("fetch", fetchMock);

		await expect(cloro.run("gemini", "What is a well-reviewed speaker?")).rejects.toThrow(
			'Cloro task submission failed (401: {"error":"Invalid or missing API key"})',
		);
	});

	// A submitted task is billed once it completes, so waiting out a queue is
	// cheaper than abandoning it — and abandoning it would only add a
	// replacement submission to the queue that caused the wait.
	it("waits out a long queue instead of abandoning a paid task", async () => {
		vi.useFakeTimers();
		let polls = 0;
		const fetchMock = vi.fn().mockImplementation((url: string) => {
			if (!url.includes("/task/")) {
				return Promise.resolve(jsonResponse({ success: true, task: { id: "task-q", status: "QUEUED" } }));
			}
			polls++;
			return Promise.resolve(
				polls < 90
					? jsonResponse({ task: { id: "task-q", status: "QUEUED" } })
					: jsonResponse({ task: { id: "task-q", status: "COMPLETED" }, response: CHATGPT_RESPONSE }),
			);
		});
		vi.stubGlobal("fetch", fetchMock);

		const startedAt = Date.now();
		const promise = cloro.run("chatgpt", "What is a well-reviewed speaker?");
		await vi.runAllTimersAsync();
		const result = await promise;

		expect(Date.now() - startedAt).toBeGreaterThan(10 * 60 * 1000);
		expect(stored(result).textContent).toContain("Sonos Era 300");
	});

	it("keeps waiting on a task Cloro is still running or retrying", async () => {
		vi.useFakeTimers();
		const startedAt = Date.now();
		vi.stubGlobal(
			"fetch",
			vi.fn().mockImplementation((url: string) => {
				if (!url.includes("/task/")) {
					return Promise.resolve(jsonResponse({ success: true, task: { id: "task-r", status: "PROCESSING" } }));
				}
				const elapsed = Date.now() - startedAt;
				if (elapsed < 30 * 60 * 1000) {
					return Promise.resolve(
						jsonResponse({ task: { id: "task-r", status: elapsed < 15 * 60 * 1000 ? "PROCESSING" : "QUEUED" } }),
					);
				}
				return Promise.resolve(
					jsonResponse({ task: { id: "task-r", status: "COMPLETED" }, response: CHATGPT_RESPONSE }),
				);
			}),
		);

		const promise = cloro.run("chatgpt", "What is a well-reviewed speaker?");
		await vi.runAllTimersAsync();

		expect(stored(await promise).textContent).toContain("Sonos Era 300");
	});

	it.each(["PROCESSING", "QUEUED"])("stops polling after one hour in %s", async (status) => {
		vi.useFakeTimers();
		const startedAt = Date.now();
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => jsonResponse({ task: { id: "task-stuck", status } })),
		);

		const promise = cloro.run("chatgpt", "What is a well-reviewed speaker?");
		const assertion = expect(promise).rejects.toThrow(`timed out after 3600s in status ${status}`);
		await vi.runAllTimersAsync();
		await assertion;

		expect(Date.now() - startedAt).toBe(60 * 60 * 1000);
	});

	it("returns an answer that lands on the poll the deadline falls on", async () => {
		vi.useFakeTimers();
		const startedAt = Date.now();
		vi.stubGlobal(
			"fetch",
			vi.fn().mockImplementation((url: string) => {
				if (!url.includes("/task/")) {
					return Promise.resolve(jsonResponse({ success: true, task: { id: "task-late", status: "PROCESSING" } }));
				}
				return Promise.resolve(
					Date.now() - startedAt < 60 * 60 * 1000
						? jsonResponse({ task: { id: "task-late", status: "PROCESSING" } })
						: jsonResponse({ task: { id: "task-late", status: "COMPLETED" }, response: CHATGPT_RESPONSE }),
				);
			}),
		);

		const promise = cloro.run("chatgpt", "What is a well-reviewed speaker?");
		await vi.runAllTimersAsync();

		expect(stored(await promise).textContent).toContain("Sonos Era 300");
	});
});
