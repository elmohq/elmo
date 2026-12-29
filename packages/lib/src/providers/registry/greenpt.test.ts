import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { extractCitations, extractTextContent } from "../../text-extraction";
import type { StructuredResearchOptions } from "../types";
import { greenpt } from "./greenpt";

const API = "https://api.greenpt.ai/v1";

const answer = (content: string) => ({
	model: "deepseek-v4.1-flash-1214",
	choices: [{ message: { role: "assistant", content } }],
});

const searchFor = (...queries: string[]) => ({
	model: "deepseek-v4.1-flash-1214",
	choices: [
		{
			message: {
				role: "assistant",
				content: "",
				tool_calls: queries.map((query, i) => ({
					id: `call-${query}-${i}`,
					type: "function",
					function: { name: "web_search", arguments: JSON.stringify({ query }) },
				})),
			},
		},
	],
});

const page = (link: string, title: string, relevant_content?: string) => ({
	link,
	title,
	snippet: `${title} snippet`,
	relevant_content,
});

/** Answers chat requests from `chats` in order and every search with `results`. */
function serve({ chats, results = [] }: { chats: object[]; results?: object[] }) {
	const sent: { url: string; body: any; headers: any }[] = [];
	const replies = [...chats];
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string, init: RequestInit) => {
			sent.push({ url, body: JSON.parse(String(init.body)), headers: init.headers });
			return Response.json(url.endsWith("/tools/websearch") ? { results } : replies.shift());
		}),
	);
	return {
		sent,
		chats: () => sent.filter((request) => request.url.endsWith("/chat/completions")).map((request) => request.body),
		searches: () => sent.filter((request) => request.url.endsWith("/tools/websearch")).map((r) => r.body.query),
	};
}

beforeEach(() => {
	vi.stubEnv("GREENPT_API_KEY", "gpt-test-key");
	vi.stubEnv("GREENPT_BASE_URL", "");
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
});

describe("greenpt run", () => {
	it("asks the pinned model directly when web search is off", async () => {
		const api = serve({ chats: [answer("Try the Ghost.")] });

		const result = await greenpt.run("kimi", "best running shoes?", { version: "kimi-k3.1-pro" });

		expect(api.sent).toHaveLength(1);
		expect(api.sent[0].url).toBe(`${API}/chat/completions`);
		expect(api.sent[0].headers).toMatchObject({ Authorization: "Bearer gpt-test-key" });
		expect(api.sent[0].body).toMatchObject({
			model: "kimi-k3.1-pro",
			messages: [{ role: "user", content: "best running shoes?" }],
		});
		expect(api.sent[0].body.tools).toBeUndefined();
		expect(result.webQueries).toEqual([]);
		expect(extractTextContent(result.rawOutput, "greenpt")).toBe("Try the Ghost.");
	});

	it("runs the searches the model asks for, and reports them with the pages the answer links to", async () => {
		const api = serve({
			chats: [
				searchFor("best running shoes 2026"),
				answer("The Ghost wins ([Runner's World](https://www.runnersworld.com/shoes))."),
			],
			results: [
				page("https://www.runnersworld.com/shoes", "Best shoes", "The Ghost is our top pick."),
				page("https://www.reddit.com/r/running", "r/running"),
			],
		});

		const result = await greenpt.run("deepseek", "best running shoes?", {
			webSearch: true,
			version: "deepseek-v4.1-flash-1214",
		});

		expect(api.searches()).toEqual(["best running shoes 2026"]);
		const reply = api.chats()[1].messages.at(-1);
		expect(reply).toMatchObject({ role: "tool", tool_call_id: "call-best running shoes 2026-0" });
		expect(reply.content).toContain("The Ghost is our top pick.");
		expect(reply.content).toContain("r/running snippet");
		expect(result.webQueries).toEqual(["best running shoes 2026"]);
		expect(extractCitations(result.rawOutput, "greenpt").map((c) => c.url)).toEqual([
			"https://www.runnersworld.com/shoes",
		]);
	});

	it("records no searches or citations when the model answers without searching", async () => {
		serve({ chats: [answer("The Ghost.")] });

		const result = await greenpt.run("deepseek", "prompt", { webSearch: true, version: "deepseek-v4.1-flash-1214" });

		expect(result.webQueries).toEqual([]);
		expect(extractCitations(result.rawOutput, "greenpt")).toEqual([]);
	});

	it("stops a model that keeps searching, and still answers every call it made", async () => {
		const api = serve({
			chats: [searchFor("a", "b", "c"), answer("Done.")],
			results: [page("https://a.example", "A")],
		});

		const result = await greenpt.run("deepseek", "prompt", { webSearch: true, version: "deepseek-v4.1-flash-1214" });

		expect(api.searches()).toEqual(["a", "b"]);
		const last = api.chats()[1];
		expect(last.messages.filter((message: any) => message.role === "tool")).toHaveLength(3);
		expect(last.tool_choice).toBe("none");
		expect(extractTextContent(result.rawOutput, "greenpt")).toBe("Done.");
	});

	it("tells the model to answer once its searches run out, so it doesn't stop at a plan to look further", async () => {
		const api = serve({ chats: [searchFor("a", "b"), answer("Done.")], results: [page("https://a.example", "A")] });

		await greenpt.run("deepseek", "prompt", { webSearch: true, version: "deepseek-v4.1-flash-1214" });

		const last = api.chats()[1].messages.at(-1);
		expect(last.role).toBe("user");
		expect(last.content).toMatch(/answer my question in full now/i);
	});

	it("lets the model search again when GreenPT rejects its query", async () => {
		const chats = [searchFor("site:nike.com"), searchFor("nike shoes"), answer("Done.")];
		vi.stubGlobal(
			"fetch",
			vi.fn(async (url: string, init: RequestInit) => {
				if (url.endsWith("/chat/completions")) return Response.json(chats.shift());
				return String(init.body).includes("site:")
					? new Response("Query was empty after removing unsupported search operators", { status: 400 })
					: Response.json({ results: [page("https://nike.com", "Nike")] });
			}),
		);

		const result = await greenpt.run("deepseek", "prompt", { webSearch: true, version: "deepseek-v4.1-flash-1214" });

		expect(result.webQueries).toEqual(["nike shoes"]);
		expect(extractTextContent(result.rawOutput, "greenpt")).toBe("Done.");
	});

	it("fails the run when a search fails, rather than store an ungrounded answer", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async (url: string) =>
				url.endsWith("/tools/websearch")
					? new Response("Search failed", { status: 500 })
					: Response.json(searchFor("a")),
			),
		);

		await expect(
			greenpt.run("deepseek", "prompt", { webSearch: true, version: "deepseek-v4.1-flash-1214" }),
		).rejects.toThrow(/500/);
	});

	it("sends every request to an overridden host, such as the US endpoint", async () => {
		vi.stubEnv("GREENPT_BASE_URL", "https://api.us.greenpt.ai/v1/");
		const api = serve({ chats: [searchFor("a"), answer("Done.")] });

		await greenpt.run("deepseek", "prompt", { webSearch: true, version: "deepseek-v4.1-flash-1214" });

		expect(new Set(api.sent.map((request) => new URL(request.url).host))).toEqual(new Set(["api.us.greenpt.ai"]));
	});
});

function research<T>(options: StructuredResearchOptions<T>) {
	if (!greenpt.runStructuredResearch) throw new Error("greenpt should support structured research");
	return greenpt.runStructuredResearch(options);
}

describe("greenpt when the API is struggling", () => {
	const degraded = (status = 503, headers: Record<string, string> = { "retry-after": "5" }) =>
		Response.json({ error: "Service temporarily degraded. Please retry." }, { status, headers });

	/** Answers from `replies` in order, repeating the last, and records when each request arrived. */
	function serveReplies(...replies: (() => Response)[]) {
		const requests: { path: string; at: number }[] = [];
		const startedAt = Date.now();
		vi.stubGlobal(
			"fetch",
			vi.fn(async (url: string) => {
				requests.push({ path: url.replace(API, ""), at: Date.now() - startedAt });
				return replies[Math.min(requests.length, replies.length) - 1]();
			}),
		);
		return requests;
	}

	const run = async (webSearch = false) => {
		const settled = greenpt.run("deepseek", "best running shoes?", { webSearch }).then(
			(result) => ({ text: extractTextContent(result.rawOutput, "greenpt"), error: undefined }),
			(error: Error) => ({ text: undefined, error }),
		);
		await vi.runAllTimersAsync();
		return settled;
	};

	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it.each([429, 503, 504])("asks again after a %i, no sooner than GreenPT says", async (status) => {
		const requests = serveReplies(
			() => degraded(status, { "retry-after": "20" }),
			() => Response.json(answer("Try the Ghost.")),
		);

		expect((await run()).text).toBe("Try the Ghost.");
		expect(requests).toHaveLength(2);
		expect(requests[1].at).toBeGreaterThanOrEqual(20_000);
	});

	it("waits before asking again when GreenPT doesn't say how long", async () => {
		const requests = serveReplies(
			() => degraded(503, {}),
			() => Response.json(answer("Try the Ghost.")),
		);

		expect((await run()).text).toBe("Try the Ghost.");
		expect(requests[1].at).toBeGreaterThanOrEqual(1_000);
	});

	it("keeps the searches already made when a later request fails", async () => {
		const requests = serveReplies(
			() => Response.json(searchFor("best running shoes 2026")),
			() => degraded(),
			() => Response.json({ results: [page("https://www.runnersworld.com/shoes", "Best shoes")] }),
			() => degraded(),
			() => Response.json(answer("The Ghost wins.")),
		);

		expect((await run(true)).text).toBe("The Ghost wins.");
		expect(requests.map((request) => request.path)).toEqual([
			"/chat/completions",
			"/tools/websearch",
			"/tools/websearch",
			"/chat/completions",
			"/chat/completions",
		]);
	});

	it("fails the run with GreenPT's error when the outage outlasts a couple of minutes", async () => {
		const requests = serveReplies(() => degraded());

		expect((await run()).error?.message).toMatch(/503.*temporarily degraded/);
		const lastAttempt = requests.at(-1)?.at ?? 0;
		expect(lastAttempt).toBeGreaterThan(120_000);
		expect(lastAttempt).toBeLessThan(300_000);
	});

	it("doesn't repeat a request GreenPT refuses", async () => {
		const requests = serveReplies(() => Response.json({ error: "Invalid API key" }, { status: 401 }));

		expect((await run()).error?.message).toContain("Invalid API key");
		expect(requests).toHaveLength(1);
	});
});

describe("greenpt structured research", () => {
	const schema = z.object({ name: z.string(), competitors: z.array(z.string()).describe("Up to 10 direct rivals") });
	const nike = { name: "Nike", competitors: ["Adidas"] };

	it("searches first, then asks for the object with what it found", async () => {
		const api = serve({
			chats: [searchFor("nike competitors", "nike products"), answer(JSON.stringify(nike))],
			results: [page("https://example.com", "Adidas and Nike")],
		});

		expect((await research({ prompt: "Research nike.com", schema })).object).toEqual(nike);
		expect(api.searches()).toEqual(["nike competitors", "nike products"]);
		const [plan, final] = api.chats();
		expect(plan.response_format).toBeUndefined();
		expect(final.response_format.type).toBe("json_schema");
		expect(JSON.stringify(final.messages)).toContain("Adidas and Nike");
		expect(JSON.stringify(final.messages)).toContain("Up to 10 direct rivals");
	});

	it.each([
		["the EU endpoint", "", "deepseek-v4.1-flash-1214"],
		["the US endpoint, which lacks the 1214 snapshot", "https://api.us.greenpt.ai/v1", "deepseek-v4.1-flash-1017"],
	])("uses a model served by %s", async (_endpoint, baseUrl, model) => {
		vi.stubEnv("GREENPT_BASE_URL", baseUrl);
		const api = serve({ chats: [answer(JSON.stringify(nike))] });

		await research({ prompt: "p", schema, webSearch: false });

		expect(api.sent[0].body.model).toBe(model);
	});

	it("makes one request without search for a completion over supplied context", async () => {
		const api = serve({ chats: [answer(JSON.stringify(nike))] });

		await research({ prompt: "p", schema, webSearch: false });

		expect(api.sent).toHaveLength(1);
		expect(api.sent[0].body.tools).toBeUndefined();
		expect(JSON.stringify(api.sent[0].body.messages)).toContain("Up to 10 direct rivals");
	});

	it("rejects a reply that doesn't match the schema, or has no content", async () => {
		serve({ chats: [answer(JSON.stringify({ name: "Nike" })), answer("")] });

		await expect(research({ prompt: "p", schema, webSearch: false })).rejects.toThrow();
		await expect(research({ prompt: "p", schema, webSearch: false })).rejects.toThrow(/no JSON content/);
	});
});
