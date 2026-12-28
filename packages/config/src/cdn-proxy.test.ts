import { describe, expect, it } from "vitest";
import { cdnProxyConfig } from "./cdn-proxy";

const proxy = { path: "/api/thing", to: "https://third-party.example/thing" };

describe("cdnProxyConfig", () => {
	it("keeps the visitor's session from reaching the origin when proxied in-process", () => {
		const { routeRules } = cdnProxyConfig([proxy]);
		expect(routeRules["/api/thing"].proxy.filterHeaders).toEqual(expect.arrayContaining(["cookie", "authorization"]));
	});

	it("keeps the visitor's session from reaching the origin through a Vercel rewrite", () => {
		const [route] = cdnProxyConfig([proxy]).vercelRoutes;
		const deleted = route.transforms.filter((t) => t.op === "delete").map((t) => t.target.key);
		expect(route).toMatchObject({ src: "/api/thing", dest: "https://third-party.example/thing" });
		expect(deleted).toEqual(expect.arrayContaining(["cookie", "authorization"]));
	});

	it("only opts a rewrite into CDN caching when asked", () => {
		const [uncached, cached] = cdnProxyConfig([proxy, { ...proxy, cache: true }]).vercelRoutes;
		expect(uncached.headers).toBeUndefined();
		expect(cached.headers).toEqual({ "x-vercel-enable-rewrite-caching": "1" });
	});

	it("adds the given response headers on both paths", () => {
		const headers = { "Content-Security-Policy": "default-src 'none'; sandbox" };
		const { routeRules, vercelRoutes } = cdnProxyConfig([{ ...proxy, headers }]);
		expect(routeRules["/api/thing"].headers).toEqual(headers);
		expect(vercelRoutes[0].headers).toEqual(headers);
	});
});
