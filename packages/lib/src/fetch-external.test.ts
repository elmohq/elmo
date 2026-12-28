import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { fetchExternal } from "./fetch-external";

let server: Server;
let port: number;
let connections: number;

beforeAll(async () => {
	server = createServer((_req, res) => res.end("internal-only"));
	server.on("connection", () => connections++);
	await new Promise<void>((resolve) => server.listen(0, "::", resolve));
	port = (server.address() as AddressInfo).port;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

beforeEach(() => {
	connections = 0;
});

it("uses a server that counts the connections it gets", async () => {
	await fetch(`http://127.0.0.1:${port}/`);
	expect(connections).toBe(1);
});

it.each(["127.0.0.1", "localhost", "[::1]", "[::ffff:127.0.0.1]", "2130706433", "0x7f.1", "127.1", "localhost."])(
	"never connects to the internal host %s",
	async (host) => {
		await expect(fetchExternal(`http://${host}:${port}/`, { maxBytes: 1024 })).rejects.toThrow(/not allowed/);
		await expect(fetchExternal(`https://${host}:${port}/`, { maxBytes: 1024 })).rejects.toThrow(/not allowed/);
		expect(connections).toBe(0);
	},
);
