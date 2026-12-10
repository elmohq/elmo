import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { BlockedAddressError, httpRequest, isPublicAddress } from "./index";

let server: Server;
let port: number;
let connections: number;

beforeAll(async () => {
	server = createServer((req, res) => {
		if (req.url === "/redirect") {
			res.writeHead(302, { location: "/landing" });
			return res.end();
		}
		if (req.url === "/loop") {
			res.writeHead(302, { location: "/loop" });
			return res.end();
		}
		if (req.url === "/credentials") {
			res.writeHead(302, { location: `http://%zz@127.0.0.1:${port}/` });
			return res.end();
		}
		if (req.url === "/gzip") {
			res.writeHead(200, { "content-encoding": "gzip" });
			return res.end(gzipSync("x".repeat(10_000)));
		}
		res.writeHead(200, { "content-type": "text/plain" });
		res.end(`internal-only ${req.url}`);
	});
	server.on("connection", () => connections++);
	await new Promise<void>((resolve) => server.listen(0, "::", resolve));
	port = (server.address() as AddressInfo).port;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

beforeEach(() => {
	connections = 0;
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
		"192.0.0.1",
		"192.0.2.1",
		"198.51.100.1",
		"203.0.113.1",
		"240.0.0.1",
		"::1",
		"::",
		"::ffff:127.0.0.1",
		"::ffff:169.254.169.254",
		"::127.0.0.1",
		"fd00::1",
		"fd00:ec2::254",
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

describe("httpRequest", () => {
	it("reaches the test server when private addresses are allowed", async () => {
		const response = await httpRequest({ url: `http://127.0.0.1:${port}/page` }, { allowPrivateNetwork: true });

		expect(response.body).toBe("internal-only /page");
		expect(connections).toBe(1);
	});

	it.each(["127.0.0.1", "localhost", "[::1]", "[::ffff:127.0.0.1]", "2130706433", "0x7f.1", "127.1", "localhost."])(
		"never connects to the internal host %s",
		async (host) => {
			await expect(httpRequest({ url: `http://${host}:${port}/` })).rejects.toThrow(BlockedAddressError);
			await expect(httpRequest({ url: `https://${host}:${port}/` })).rejects.toThrow(BlockedAddressError);
			expect(connections).toBe(0);
		},
	);

	it("refuses schemes other than HTTP and HTTPS", async () => {
		await expect(httpRequest({ url: "file:///etc/passwd" })).rejects.toThrow(BlockedAddressError);
	});

	it("follows redirects up to the limit", async () => {
		const response = await httpRequest(
			{ url: `http://127.0.0.1:${port}/redirect`, maxRedirects: 5 },
			{ allowPrivateNetwork: true },
		);

		expect(response.url).toBe(`http://127.0.0.1:${port}/landing`);
		expect(response.body).toBe("internal-only /landing");
		await expect(
			httpRequest({ url: `http://127.0.0.1:${port}/loop`, maxRedirects: 3 }, { allowPrivateNetwork: true }),
		).rejects.toThrow(/More than 3 redirects/);
	});

	it("refuses URLs with embedded credentials, including ones a redirect points to", async () => {
		await expect(
			httpRequest({ url: `http://user:pass@127.0.0.1:${port}/` }, { allowPrivateNetwork: true }),
		).rejects.toThrow(/embedded credentials/);
		await expect(
			httpRequest({ url: `http://127.0.0.1:${port}/credentials`, maxRedirects: 5 }, { allowPrivateNetwork: true }),
		).rejects.toThrow(/embedded credentials/);
		expect(connections).toBe(1);
	});

	it("returns a redirect as-is without a redirect limit", async () => {
		const response = await httpRequest({ url: `http://127.0.0.1:${port}/redirect` }, { allowPrivateNetwork: true });

		expect(response.status).toBe(302);
		expect(response.headers.location).toBe("/landing");
	});

	it("caps a compressed body by its decompressed size", async () => {
		const response = await httpRequest(
			{ url: `http://127.0.0.1:${port}/gzip`, maxBytes: 100 },
			{ allowPrivateNetwork: true },
		);

		expect(response.body).toBe("x".repeat(100));
	});
});
