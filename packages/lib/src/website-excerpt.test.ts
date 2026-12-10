import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { HttpResponse, http, passthrough } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getWebsiteExcerpt } from "./website-excerpt";

const JINA = "https://r.jina.ai/";
// The direct fetch looks hostnames up in real DNS to check they're public, so tests that reach it name the site by a
// public IP instead. MSW answers before anything connects.
const SITE = "https://8.8.8.8";

type Reply = () => Response | Promise<Response>;

const network = setupServer();
let requests: Request[] = [];

beforeAll(() => network.listen({ onUnhandledFrame: "error" }));
afterAll(() => network.close());

/** Answers Jina Reader with `jina` and every other host with `site`; a missing one fails the request. */
function serve(replies: { jina?: Reply; site?: Reply }) {
	network.use(
		http.all("*", ({ request }) => {
			requests.push(request);
			const reply = request.url.startsWith(JINA) ? replies.jina : replies.site;
			return reply ? reply() : HttpResponse.error();
		}),
	);
}

function html(body: string | ReadableStream, status = 200): Response {
	return new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
}

function text(body: string): Response {
	return new Response(body, { headers: { "content-type": "text/plain" } });
}

const status = (code: number) => () => new Response(null, { status: code });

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
	network.resetHandlers();
	requests = [];
	vi.unstubAllEnvs();
});

describe("getWebsiteExcerpt", () => {
	it("returns Jina content and skips the fallback when Jina succeeds", async () => {
		serve({ jina: () => text("# Acme\nFrom Jina reader") });

		const excerpt = await getWebsiteExcerpt("acme.com");

		expect(excerpt).toContain("From Jina reader");
		expect(requests.map((request) => request.url)).toEqual(["https://r.jina.ai/https://acme.com"]);
	});

	it("prepends a scheme to a bare domain that carries a path", async () => {
		serve({ jina: () => text("content") });

		await getWebsiteExcerpt("nike.com/golf");

		expect(requests[0].url).toBe("https://r.jina.ai/https://nike.com/golf");
	});

	it("preserves an absolute page URL through both excerpt sources", async () => {
		const pageUrl = `${SITE}/golf?category=clubs`;
		serve({ jina: status(401), site: () => html(ARTICLE_HTML) });

		await getWebsiteExcerpt(pageUrl);

		expect(requests.map((request) => request.url)).toEqual([`https://r.jina.ai/${pageUrl}`, pageUrl]);
	});

	it("sends an Authorization header to Jina when JINA_API_KEY is set", async () => {
		vi.stubEnv("JINA_API_KEY", "jina_test_key");
		serve({ jina: () => text("content") });

		await getWebsiteExcerpt("acme.com");

		expect(requests[0].headers.get("authorization")).toBe("Bearer jina_test_key");
	});

	it("sends no Authorization header when JINA_API_KEY is unset", async () => {
		vi.stubEnv("JINA_API_KEY", "");
		serve({ jina: () => text("content") });

		await getWebsiteExcerpt("acme.com");

		expect(requests[0].headers.get("authorization")).toBeNull();
	});

	it("falls back to fetching the page and reading it with Readability when Jina is blocked", async () => {
		serve({ jina: status(401), site: () => html(ARTICLE_HTML) });

		const excerpt = await getWebsiteExcerpt(SITE);

		expect(excerpt).toContain("autonomous mobile robots");
		// Readability strips chrome like the nav and returns clean text (no HTML tags).
		expect(excerpt).not.toContain("Careers");
		expect(excerpt).not.toContain("<p>");
	});

	it("follows the site's redirects when fetching the page directly", async () => {
		serve({
			jina: status(401),
			site: () =>
				requests.at(-1)?.url === `${SITE}/`
					? new Response(null, { status: 301, headers: { location: "/home" } })
					: html(ARTICLE_HTML),
		});

		expect(await getWebsiteExcerpt(SITE)).toContain("autonomous mobile robots");
		expect(requests.at(-1)?.url).toBe(`${SITE}/home`);
	});

	it("keeps headings and list items when falling back to Readability", async () => {
		const page = ARTICLE_HTML.replace(
			"</article>",
			`<h2>Products</h2>
		<ul>
			<li>Picker fleet for small-parts fulfillment</li>
			<li>Pallet movers for cross-docking</li>
		</ul>
		</article>`,
		);
		serve({ jina: status(401), site: () => html(page) });

		const lines = (await getWebsiteExcerpt(SITE)).split("\n");

		expect(lines).toContain("## Products");
		expect(lines).toContain("- Picker fleet for small-parts fulfillment");
		expect(lines).toContain("- Pallet movers for cross-docking");
	});

	it("continues past Jina when it can't be reached", async () => {
		serve({ site: () => html(ARTICLE_HTML) });

		expect(await getWebsiteExcerpt(SITE)).toContain("autonomous mobile robots");
	});

	it("returns an empty string when both tiers fail", async () => {
		serve({ jina: status(401), site: status(500) });

		expect(await getWebsiteExcerpt(SITE)).toBe("");
	});

	it("caps the excerpt at 200 lines", async () => {
		serve({ jina: () => text(Array.from({ length: 300 }, (_, i) => `line ${i}`).join("\n")) });

		const excerpt = await getWebsiteExcerpt("acme.com");

		expect(excerpt.split("\n")).toHaveLength(200);
		expect(excerpt).toContain("line 199");
		expect(excerpt).not.toContain("line 200");
	});

	it("stops reading a site that sends an endless body", async () => {
		let sent = 0;
		const chunk = new TextEncoder().encode(`<p>${"Acme builds warehouse robots. ".repeat(2000)}</p>\n`);
		serve({
			jina: status(401),
			site: () =>
				html(
					new ReadableStream<Uint8Array>({
						start(controller) {
							controller.enqueue(new TextEncoder().encode("<!DOCTYPE html><html><body><article>"));
						},
						pull(controller) {
							sent += chunk.byteLength;
							controller.enqueue(chunk);
						},
					}),
				),
		});

		expect(await getWebsiteExcerpt(SITE)).toContain("warehouse robots");
		expect(sent).toBeLessThan(4 * 1024 * 1024);
	});

	it("returns an empty string for an empty URL without fetching", async () => {
		serve({});

		expect(await getWebsiteExcerpt("")).toBe("");
		expect(requests).toHaveLength(0);
	});
});

describe("getWebsiteExcerpt with an internal URL", () => {
	let internal: Server;
	let port: number;
	let connections = 0;

	beforeAll(async () => {
		internal = createServer((_req, res) => res.end("<html><body><h1>internal-only marker</h1></body></html>"));
		internal.on("connection", () => connections++);
		await new Promise<void>((resolve) => internal.listen(0, "127.0.0.1", resolve));
		port = (internal.address() as AddressInfo).port;
	});

	afterAll(() => new Promise<void>((resolve) => internal.close(() => resolve())));

	it("never connects to it when Jina can't read it either", async () => {
		network.use(
			http.all(`${JINA}*`, status(502)),
			http.all("*", () => passthrough()),
		);

		expect(await getWebsiteExcerpt(`http://127.0.0.1:${port}/`)).toBe("");
		expect(await getWebsiteExcerpt(`http://localhost:${port}/`)).toBe("");
		expect(connections).toBe(0);
	});
});
