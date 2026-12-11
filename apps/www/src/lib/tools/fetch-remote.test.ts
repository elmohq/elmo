import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchRemoteText } from "./fetch-remote";
import { ToolError } from "./site-url";

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("fetchRemoteText", () => {
	it("refuses a redirect onto a private address with a readable error", async () => {
		const fetchMock = vi.fn(
			async () => new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest/meta-data" } }),
		);
		vi.stubGlobal("fetch", fetchMock);

		const result = fetchRemoteText(new URL("https://acme.com/robots.txt"));
		await expect(result).rejects.toThrow(ToolError);
		await expect(result).rejects.toThrow(/private address/);
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("refuses an IP literal before making a request", async () => {
		const fetchMock = vi.fn();
		vi.stubGlobal("fetch", fetchMock);

		await expect(fetchRemoteText(new URL("http://10.0.0.1/"))).rejects.toThrow(ToolError);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("cuts the body off at the byte cap", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response("a".repeat(5_000), { status: 200 })),
		);

		const response = await fetchRemoteText(new URL("https://acme.com/"), { maxBytes: 1_000 });
		expect(response.body).toHaveLength(1_000);
		expect(response.truncated).toBe(true);
	});
});
