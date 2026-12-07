import { type LookupAddress, type LookupOptions, lookup } from "node:dns";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";
import { Agent } from "undici";

const MAX_REDIRECTS = 5;

export function isPublicAddress(address: string): boolean {
	if (!ipaddr.isValid(address)) return false;
	// process() unwraps IPv4-mapped IPv6 addresses, so they're judged by the IPv4 address they carry.
	return ipaddr.process(address).range() === "unicast";
}

export class NonPublicAddressError extends Error {
	constructor(target: string) {
		super(`Refusing to fetch non-public address: ${target}`);
		this.name = "NonPublicAddressError";
	}
}

type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

/** Validates the addresses the connection will actually use, so DNS rebinding can't swap one in after a check. */
function publicOnlyLookup(hostname: string, options: LookupOptions, callback: LookupCallback): void {
	lookup(hostname, { ...options, all: true }, (err, addresses) => {
		if (err) return callback(err, []);
		const blocked = addresses.find((a) => !isPublicAddress(a.address));
		if (blocked || addresses.length === 0) {
			return callback(new NonPublicAddressError(`${hostname} (${blocked?.address ?? "no addresses"})`), []);
		}
		if (options.all) return callback(null, addresses);
		callback(null, addresses[0].address, addresses[0].family);
	});
}

const publicOnlyAgent = new Agent({ connect: { lookup: publicOnlyLookup } });

/** Node skips the lookup hook for IP-literal hosts, so those are checked here. */
function assertPublicUrl(url: URL): void {
	if (url.protocol !== "http:" && url.protocol !== "https:") {
		throw new NonPublicAddressError(url.href);
	}
	const host = url.hostname.replace(/^\[|\]$/g, "");
	if (isIP(host) !== 0 && !isPublicAddress(host)) {
		throw new NonPublicAddressError(host);
	}
}

/** `fetch` for user-supplied URLs: only connects to public IPs, including across redirects. */
export async function fetchPublic(input: string, init: Omit<RequestInit, "redirect"> = {}): Promise<Response> {
	let url = new URL(input);
	for (let redirects = 0; ; redirects++) {
		assertPublicUrl(url);
		const response = await fetch(url, {
			...init,
			redirect: "manual",
			// @ts-expect-error Node's fetch accepts an undici dispatcher, which the DOM RequestInit type doesn't declare.
			dispatcher: publicOnlyAgent,
		});
		const location = response.headers.get("location");
		if (response.status < 300 || response.status >= 400 || !location) {
			return response;
		}
		await response.body?.cancel();
		if (redirects >= MAX_REDIRECTS) {
			throw new Error(`Too many redirects fetching ${input}`);
		}
		url = new URL(location, url);
	}
}
