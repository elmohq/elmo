import { beforeEach, describe, expect, it, vi } from "vitest";
import type { HttpResponse } from "./http";
import { auditSites } from "./index";

const routes = new Map<string, string>();

// The local test server only speaks HTTP, so HTTPS answers come from a table; http:// still gets the real refusal.
vi.mock("./http", async (importOriginal) => {
	const original = await importOriginal<typeof import("./http")>();
	const httpRequest: typeof original.httpRequest = async (request, allowPrivateNetwork) => {
		if (!request.url.startsWith("https://")) return original.httpRequest(request, allowPrivateNetwork);
		const body = routes.get(request.url);
		const response: HttpResponse = {
			url: request.url,
			status: body === undefined ? 404 : 200,
			headers: { "content-type": request.url.endsWith(".xml") ? "application/xml" : "text/html" },
			body: body ?? "",
			bytes: Buffer.from(body ?? ""),
		};
		return response;
	};
	return { ...original, httpRequest };
});

const html = (title: string) => `<!doctype html><html><head><title>${title}</title></head><body>${title}</body></html>`;

async function auditedSite() {
	const report = await auditSites({ website: "https://example.com", budget: { delayMs: 0 } });
	const site = report.sites[0];
	return { pages: site?.pages, sitemap: site?.checks.find((check) => check.id === "sitemap")?.status };
}

describe("sitemaps that list http:// addresses on an HTTPS site", () => {
	beforeEach(() => {
		routes.clear();
		routes.set("https://example.com/", html("Home"));
		routes.set("https://example.com/guide", html("Guide"));
	});

	it("reads the child of a sitemap index", async () => {
		routes.set(
			"https://example.com/sitemap.xml",
			"<sitemapindex><sitemap><loc>http://example.com/posts.xml</loc></sitemap></sitemapindex>",
		);
		routes.set("https://example.com/posts.xml", "<urlset><url><loc>https://example.com/guide</loc></url></urlset>");

		expect(await auditedSite()).toEqual({
			pages: ["https://example.com/", "https://example.com/guide"],
			sitemap: "pass",
		});
	});

	it("samples the pages", async () => {
		routes.set("https://example.com/sitemap.xml", "<urlset><url><loc>http://example.com/guide</loc></url></urlset>");

		expect(await auditedSite()).toEqual({
			pages: ["https://example.com/", "https://example.com/guide"],
			sitemap: "pass",
		});
	});
});
