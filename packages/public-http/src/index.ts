import { promises as dns, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { type Duplex, pipeline } from "node:stream";
import zlib from "node:zlib";
import ipaddr from "ipaddr.js";

export interface HttpRequest {
	url: string;
	method?: "GET" | "HEAD";
	headers?: Record<string, string>;
	timeoutMs?: number;
	maxBytes?: number;
	/** 0 returns a redirect response as-is. */
	maxRedirects?: number;
	signal?: AbortSignal;
}

export interface HttpResponse {
	/** Where the request ended up, after any redirects it followed. */
	url: string;
	status: number;
	/** Lowercased names; repeated headers joined with ", ". */
	headers: Record<string, string>;
	body: string;
	bytes: Buffer;
}

export interface HttpOptions {
	/** Only for tests and local tools that fetch from servers on this machine. */
	allowPrivateNetwork?: boolean;
}

export class BlockedAddressError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "BlockedAddressError";
	}
}

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;
const DEADLINE_MS = 30_000;

/** Only ordinary internet addresses pass, so a range ipaddr.js doesn't classify as unicast is refused. */
export function isPublicAddress(address: string): boolean {
	if (!ipaddr.isValid(address)) return false;
	return ipaddr.process(address).range() === "unicast";
}

async function resolvePublic(host: string): Promise<LookupAddress[]> {
	const addresses = await dns.lookup(host, { all: true });
	const blocked = addresses.find((entry) => !isPublicAddress(entry.address));
	if (blocked || addresses.length === 0) {
		const address = blocked?.address ?? "no addresses";
		throw new BlockedAddressError(
			isIP(host)
				? `${host} is a private or reserved address`
				: `${host} resolves to a private or reserved address (${address})`,
		);
	}
	return addresses;
}

function pinnedLookup(addresses: LookupAddress[]): LookupFunction {
	return (_hostname, options, callback) => {
		if (options.all) return callback(null, addresses);
		callback(null, addresses[0].address, addresses[0].family);
	};
}

// Every socket these agents open is checked here, against the addresses it then connects to: the first request, each
// redirect hop, and IP-literal hosts (which Node never passes to a lookup function). Agents built with `new` also never
// read proxy settings from the environment, so a proxy can't connect on our behalf.
function publicOnly<A extends http.Agent>(agent: A): A {
	const connect = agent.createConnection.bind(agent);
	agent.createConnection = (options, callback) => {
		resolvePublic(options.host ?? "localhost")
			// Node's own agents open their socket synchronously.
			.then((addresses) => connect({ ...options, lookup: pinnedLookup(addresses) }) as Duplex)
			.then(
				(socket) => callback?.(null, socket),
				(error: Error) => callback?.(error, undefined as never),
			);
		return undefined;
	};
	return agent;
}

const publicAgents = { "http:": publicOnly(new http.Agent()), "https:": publicOnly(new https.Agent()) };
const privateAgents = { "http:": new http.Agent(), "https:": new https.Agent() };

function decoderFor(encoding: string | undefined): zlib.Gunzip | zlib.Inflate | zlib.BrotliDecompress | undefined {
	switch (encoding?.trim().toLowerCase()) {
		case "gzip":
		case "x-gzip":
			return zlib.createGunzip();
		case "deflate":
			return zlib.createInflate();
		case "br":
			return zlib.createBrotliDecompress();
		default:
			return undefined;
	}
}

function flattenHeaders(raw: http.IncomingHttpHeaders): Record<string, string> {
	const headers: Record<string, string> = {};
	for (const [name, value] of Object.entries(raw)) {
		if (value !== undefined) headers[name.toLowerCase()] = Array.isArray(value) ? value.join(", ") : value;
	}
	return headers;
}

// Decompressing as the bytes arrive is what lets `maxBytes` cap a small compressed body that would expand without limit.
function readBody(res: http.IncomingMessage, request: HttpRequest, headers: Record<string, string>): Promise<Buffer> {
	const maxBytes = request.maxBytes ?? DEFAULT_MAX_BYTES;
	const hasBody = request.method !== "HEAD" && res.statusCode !== 204 && res.statusCode !== 304;
	const decoder = hasBody ? decoderFor(headers["content-encoding"]) : undefined;
	return new Promise((resolve, reject) => {
		const chunks: Buffer[] = [];
		let size = 0;
		let done = false;
		const finish = () => {
			if (done) return;
			done = true;
			resolve(Buffer.concat(chunks));
		};
		const fail = (error: Error) => {
			if (done) return;
			done = true;
			reject(error);
		};
		const stream = decoder ? pipeline(res, decoder, (error) => error && fail(error)) : res;
		stream.on("data", (chunk: Buffer) => {
			if (done) return;
			size += chunk.length;
			if (size > maxBytes) chunks.push(chunk.subarray(0, chunk.length - (size - maxBytes)));
			else chunks.push(chunk);
			if (size >= maxBytes) {
				finish();
				res.destroy();
			}
		});
		stream.on("end", finish);
		stream.on("error", fail);
		res.on("aborted", () => fail(new Error(`Connection closed while reading ${request.url}`)));
	});
}

function requestOnce(url: URL, request: HttpRequest, options: HttpOptions): Promise<HttpResponse> {
	if (url.protocol !== "http:" && url.protocol !== "https:") {
		return Promise.reject(new BlockedAddressError(`Only HTTP and HTTPS URLs can be fetched: ${url}`));
	}
	if (url.username || url.password) {
		return Promise.reject(new Error(`URLs with embedded credentials can't be fetched: ${url.host}`));
	}
	const agent = (options.allowPrivateNetwork ? privateAgents : publicAgents)[url.protocol];
	const transport = url.protocol === "https:" ? https : http;

	return new Promise((resolve, reject) => {
		let deadline: NodeJS.Timeout | undefined;
		const settle =
			<T>(fn: (value: T) => void) =>
			(value: T) => {
				clearTimeout(deadline);
				fn(value);
			};
		let req: http.ClientRequest;
		try {
			req = transport.request(
				url,
				{
					agent,
					method: request.method ?? "GET",
					headers: { "accept-encoding": "gzip, deflate, br", ...request.headers },
					timeout: request.timeoutMs ?? DEFAULT_TIMEOUT_MS,
					signal: request.signal,
				},
				(res) => {
					const headers = flattenHeaders(res.headers);
					readBody(res, request, headers)
						.then(
							settle((bytes: Buffer) =>
								resolve({
									url: url.toString(),
									status: res.statusCode ?? 0,
									headers,
									body: bytes.toString("utf8"),
									bytes,
								}),
							),
						)
						.catch(settle(reject));
				},
			);
		} catch (error) {
			reject(error);
			return;
		}
		// Armed only once the request exists, since building it can throw. `timeout` only fires on an idle socket, so a
		// server dripping bytes needs a deadline of its own.
		deadline = setTimeout(() => req.destroy(new Error(`Took too long fetching ${url}`)), DEADLINE_MS);
		req.on("timeout", () => req.destroy(new Error(`Timed out fetching ${url}`)));
		req.on("error", settle(reject));
		req.end();
	});
}

/** Fetches a URL that came from outside, refusing to connect to anything that isn't a public internet address. */
export async function httpRequest(request: HttpRequest, options: HttpOptions = {}): Promise<HttpResponse> {
	let url = new URL(request.url);
	const maxRedirects = request.maxRedirects ?? 0;
	for (let redirects = 0; ; redirects++) {
		const response = await requestOnce(url, request, options);
		const location = response.headers.location;
		if (maxRedirects === 0 || response.status < 300 || response.status >= 400 || !location) return response;
		if (redirects >= maxRedirects) throw new Error(`More than ${maxRedirects} redirects fetching ${request.url}`);
		url = new URL(location, url);
	}
}
