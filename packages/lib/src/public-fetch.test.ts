import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { fetchPublic, isPublicAddress } from "./public-fetch";
import { getWebsiteExcerpt } from "./website-excerpt";

const undiciFetch = vi.hoisted(() => ({ stub: undefined as ((...args: unknown[]) => Promise<Response>) | undefined }));

vi.mock("undici", async (importOriginal) => {
	const undici = await importOriginal<typeof import("undici")>();
	return {
		...undici,
		fetch: (...args: Parameters<typeof undici.fetch>) =>
			undiciFetch.stub ? undiciFetch.stub(...args) : undici.fetch(...args),
	};
});

let server: Server;
let port: number;
let requests: number;

beforeAll(async () => {
	server = createServer((_req, res) => {
		requests++;
		res.writeHead(200, { "content-type": "text/html" });
		res.end("<html><body><h1>internal-only marker</h1></body></html>");
	});
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	port = (server.address() as AddressInfo).port;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

afterEach(() => {
	requests = 0;
	undiciFetch.stub = undefined;
	vi.unstubAllGlobals();
});

describe("isPublicAddress", () => {
	it.each(["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"])("allows %s", (address) => {
		expect(isPublicAddress(address)).toBe(true);
	});

	it.each([
		"127.0.0.1",
		"10.1.2.3",
		"172.16.0.1",
		"192.168.1.1",
		"169.254.169.254",
		"100.64.0.1",
		"0.0.0.0",
		"::1",
		"::",
		"::ffff:127.0.0.1",
		"fd00::1",
		"fe80::1",
		"64:ff9b::7f00:1",
		"2002:7f00:1::",
		"2001:0:7f00:1::",
		"2001:db8::1",
		"198.18.0.1",
		"224.0.0.1",
		"255.255.255.255",
		"not-an-ip",
	])("refuses %s", (address) => {
		expect(isPublicAddress(address)).toBe(false);
	});
});

describe("fetchPublic", () => {
	it.each(["127.0.0.1", "[::ffff:127.0.0.1]", "2130706433", "0x7f.1"])(
		"refuses the loopback literal %s without connecting",
		async (host) => {
			await expect(fetchPublic(`http://${host}:${port}/`)).rejects.toThrow(/non-public/);
			expect(requests).toBe(0);
		},
	);

	it("refuses a hostname that resolves to a private address without connecting", async () => {
		await expect(fetchPublic(`http://localhost:${port}/`)).rejects.toThrow();
		expect(requests).toBe(0);
	});

	it("refuses a redirect to a private address", async () => {
		const fetchMock = vi.fn(
			async () => new Response(null, { status: 302, headers: { location: `http://127.0.0.1:${port}/` } }),
		);
		undiciFetch.stub = fetchMock;

		await expect(fetchPublic("https://acme.com/")).rejects.toThrow(/non-public/);
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("follows redirects between public addresses", async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: "/home" } }))
			.mockResolvedValueOnce(new Response("ok", { status: 200 }));
		undiciFetch.stub = fetchMock;

		const response = await fetchPublic("https://acme.com/");
		expect(await response.text()).toBe("ok");
		expect(String(fetchMock.mock.calls[1][0])).toBe("https://acme.com/home");
	});
});

describe("getWebsiteExcerpt with an internal URL", () => {
	it("does not read the internal service when Jina fails", async () => {
		const realFetch = globalThis.fetch;
		vi.stubGlobal(
			"fetch",
			vi.fn((input: string | URL, init?: RequestInit) =>
				String(input).startsWith("https://r.jina.ai/")
					? Promise.resolve(new Response(null, { status: 502 }))
					: realFetch(input, init),
			),
		);

		expect(await getWebsiteExcerpt(`http://127.0.0.1:${port}/`)).toBe("");
		expect(await getWebsiteExcerpt(`http://localhost:${port}/`)).toBe("");
		expect(requests).toBe(0);
	});
});
