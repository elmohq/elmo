import { type LookupAddress, type LookupOptions, lookup } from "node:dns";
import { BlockList, isIP } from "node:net";
import { Agent } from "undici";

const MAX_REDIRECTS = 5;

const NON_PUBLIC_RANGES: [string, number, "ipv4" | "ipv6"][] = [
	["0.0.0.0", 8, "ipv4"],
	["10.0.0.0", 8, "ipv4"],
	["100.64.0.0", 10, "ipv4"],
	["127.0.0.0", 8, "ipv4"],
	["169.254.0.0", 16, "ipv4"],
	["172.16.0.0", 12, "ipv4"],
	["192.0.0.0", 24, "ipv4"],
	["192.0.2.0", 24, "ipv4"],
	["192.88.99.0", 24, "ipv4"],
	["192.168.0.0", 16, "ipv4"],
	["198.18.0.0", 15, "ipv4"],
	["198.51.100.0", 24, "ipv4"],
	["203.0.113.0", 24, "ipv4"],
	["224.0.0.0", 4, "ipv4"],
	["240.0.0.0", 4, "ipv4"],
	// Covers loopback and unspecified; IPv4-mapped, IPv4-compatible, NAT64, Teredo and 6to4 addresses can all embed a private IPv4 address.
	["::", 96, "ipv6"],
	["::ffff:0:0", 96, "ipv6"],
	["64:ff9b::", 96, "ipv6"],
	["64:ff9b:1::", 48, "ipv6"],
	["2001::", 32, "ipv6"],
	["2001:db8::", 32, "ipv6"],
	["2002::", 16, "ipv6"],
	["fc00::", 7, "ipv6"],
	["fe80::", 10, "ipv6"],
	["fec0::", 10, "ipv6"],
	["ff00::", 8, "ipv6"],
];

// One list per family: a single BlockList also matches IPv4 addresses against the IPv4-mapped IPv6 range.
const nonPublic = { ipv4: new BlockList(), ipv6: new BlockList() };
for (const [address, prefix, family] of NON_PUBLIC_RANGES) {
	nonPublic[family].addSubnet(address, prefix, family);
}

export function isPublicAddress(address: string): boolean {
	const family = isIP(address);
	if (family === 0) return false;
	const type = family === 4 ? "ipv4" : "ipv6";
	return !nonPublic[type].check(address, type);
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
