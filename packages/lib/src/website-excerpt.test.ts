import { afterEach, describe, expect, it, vi } from "vitest";
import { getWebsiteExcerpt } from "./website-excerpt";

// Route the direct fetch through the same stubbed global fetch as the Jina call, so each test sees both tiers.
vi.mock("undici", async (importOriginal) => ({
	...(await importOriginal<typeof import("undici")>()),
	fetch: (...args: Parameters<typeof fetch>) => globalThis.fetch(...args),
}));

type FakeResponse = Response;

function response(opts: { status?: number; contentType?: string; body?: string | ReadableStream }): FakeResponse {
	const { status = 200, contentType = "text/plain", body = "" } = opts;
	return new Response(body, { status, headers: { "content-type": contentType } });
}

/**
 * Route a stubbed fetch to a per-tier response based on the request URL.
 * `direct` covers the tier-2 backend fetch (any non-Jina URL).
 */
function stubFetch(tiers: { jina?: FakeResponse; direct?: FakeResponse }) {
	const fetchMock = vi.fn(async (input: unknown) => {
		const url = String(input);
		if (url.startsWith("https://r.jina.ai/")) {
			if (!tiers.jina) throw new Error("unexpected jina call");
			return tiers.jina;
		}
		if (!tiers.direct) throw new Error("unexpected direct call");
		return tiers.direct;
	});
	vi.stubGlobal("fetch", fetchMock);
	return fetchMock;
}

function headersOf(call: unknown[]): Record<string, string> {
	return (call[1] as { headers: Record<string, string> }).headers;
}

// A real article so tier 2 exercises linkedom + Readability for real.
const ARTICLE_HTML = `<!DOCTYPE html>
<html><head><title>Acme Robotics</title></head>
<body>
	<nav>Home About Careers Contact</nav>
	<article>
		<h1>Acme Robotics builds warehouse automation</h1>
		<p>Acme Robotics designs autonomous mobile robots that move inventory through
		fulfillment centers, replacing fixed conveyor systems with fleets that route
		themselves around obstacles. The company sells to mid-market retailers who need
		to scale peak-season throughput without rebuilding their warehouses, and its
		software coordinates hundreds of robots from a single control plane.</p>
		<p>Founded in 2019, Acme now operates in twelve distribution centers across
		North America and reports that its robots cut order-picking time roughly in half.</p>
	</article>
	<footer>Copyright Acme Robotics</footer>
</body></html>`;

afterEach(() => {
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
	vi.clearAllMocks();
});

describe("getWebsiteExcerpt", () => {
	it("returns Jina content and skips the fallback when Jina succeeds", async () => {
		const fetchMock = stubFetch({
			jina: response({ contentType: "text/plain", body: "# Acme\nFrom Jina reader" }),
		});

		const excerpt = await getWebsiteExcerpt("acme.com");

		expect(excerpt).toContain("From Jina reader");
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(String(fetchMock.mock.calls[0][0])).toBe("https://r.jina.ai/https://acme.com");
	});

	it("prepends a scheme to a bare domain that carries a path", async () => {
		const fetchMock = stubFetch({ jina: response({ body: "content" }) });

		await getWebsiteExcerpt("nike.com/golf");

		expect(String(fetchMock.mock.calls[0][0])).toBe("https://r.jina.ai/https://nike.com/golf");
	});

	it("preserves an absolute page URL through both excerpt sources", async () => {
		const pageUrl = "https://www.nike.com/golf?category=clubs#featured";
		const fetchMock = stubFetch({
			jina: response({ status: 401 }),
			direct: response({ contentType: "text/html; charset=utf-8", body: ARTICLE_HTML }),
		});

		await getWebsiteExcerpt(pageUrl);

		expect(String(fetchMock.mock.calls[0][0])).toBe(`https://r.jina.ai/${pageUrl}`);
		expect(String(fetchMock.mock.calls[1][0])).toBe(pageUrl);
	});

	it("sends an Authorization header to Jina when JINA_API_KEY is set", async () => {
		vi.stubEnv("JINA_API_KEY", "jina_test_key");
		const fetchMock = stubFetch({ jina: response({ body: "content" }) });

		await getWebsiteExcerpt("acme.com");

		expect(headersOf(fetchMock.mock.calls[0]).Authorization).toBe("Bearer jina_test_key");
	});

	it("sends no Authorization header when JINA_API_KEY is unset", async () => {
		vi.stubEnv("JINA_API_KEY", "");
		const fetchMock = stubFetch({ jina: response({ body: "content" }) });

		await getWebsiteExcerpt("acme.com");

		expect(headersOf(fetchMock.mock.calls[0]).Authorization).toBeUndefined();
	});

	it("falls back to backend fetch + Readability when Jina is blocked (401)", async () => {
		const fetchMock = stubFetch({
			jina: response({ status: 401 }),
			direct: response({ contentType: "text/html; charset=utf-8", body: ARTICLE_HTML }),
		});

		const excerpt = await getWebsiteExcerpt("acme.com");

		expect(excerpt).toContain("autonomous mobile robots");
		// Readability strips chrome like the nav and returns clean text (no HTML tags).
		expect(excerpt).not.toContain("Careers");
		expect(excerpt).not.toContain("<p>");
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});

	it("keeps headings and list items when falling back to Readability", async () => {
		const html = ARTICLE_HTML.replace(
			"</article>",
			`<h2>Products</h2>
		<ul>
			<li>Picker fleet for small-parts fulfillment</li>
			<li>Pallet movers for cross-docking</li>
		</ul>
		</article>`,
		);
		stubFetch({
			jina: response({ status: 401 }),
			direct: response({ contentType: "text/html", body: html }),
		});

		const lines = (await getWebsiteExcerpt("acme.com")).split("\n");

		expect(lines).toContain("## Products");
		expect(lines).toContain("- Picker fleet for small-parts fulfillment");
		expect(lines).toContain("- Pallet movers for cross-docking");
	});

	it("continues past Jina when it throws (network error)", async () => {
		const fetchMock = vi.fn(async (input: unknown) => {
			const url = String(input);
			if (url.startsWith("https://r.jina.ai/")) throw new Error("network down");
			return response({ contentType: "text/html", body: ARTICLE_HTML });
		});
		vi.stubGlobal("fetch", fetchMock);

		expect(await getWebsiteExcerpt("acme.com")).toContain("autonomous mobile robots");
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});

	it("returns an empty string when both tiers fail", async () => {
		stubFetch({
			jina: response({ status: 401 }),
			direct: response({ status: 500 }),
		});

		expect(await getWebsiteExcerpt("acme.com")).toBe("");
	});

	it("caps the excerpt at 200 lines", async () => {
		const body = Array.from({ length: 300 }, (_, i) => `line ${i}`).join("\n");
		stubFetch({ jina: response({ body }) });

		const excerpt = await getWebsiteExcerpt("acme.com");

		expect(excerpt.split("\n")).toHaveLength(200);
		expect(excerpt).toContain("line 199");
		expect(excerpt).not.toContain("line 200");
	});

	it("stops reading a site that sends an endless body", async () => {
		let sent = 0;
		const chunk = new TextEncoder().encode(`<p>${"Acme builds warehouse robots. ".repeat(2000)}</p>\n`);
		const endless = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(new TextEncoder().encode("<!DOCTYPE html><html><body><article>"));
			},
			pull(controller) {
				sent += chunk.byteLength;
				controller.enqueue(chunk);
			},
		});
		stubFetch({
			jina: response({ status: 401 }),
			direct: response({ contentType: "text/html", body: endless }),
		});

		expect(await getWebsiteExcerpt("acme.com")).toContain("warehouse robots");
		expect(sent).toBeLessThan(4 * 1024 * 1024);
	});

	it("returns an empty string for an empty URL without fetching", async () => {
		const fetchMock = stubFetch({});
		expect(await getWebsiteExcerpt("")).toBe("");
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
