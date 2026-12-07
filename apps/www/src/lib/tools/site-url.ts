/**
 * Turning whatever someone pastes into a URL we are willing to fetch.
 *
 * These tools fetch a URL the visitor supplies. Everything here is syntax and
 * hostname checks that give a readable error; the address checks that actually
 * stop SSRF happen at connect time in fetchPublic from @workspace/lib.
 *
 * Pure: no network, no Node built-ins.
 */

/** An error whose message is safe to show the visitor verbatim. */
export class ToolError extends Error {}

/**
 * Hostnames that never point anywhere public. `.local`/`.internal` and friends
 * are reserved for private networks, and a hostname with no dot is a LAN name.
 */
const BLOCKED_TLDS = ["local", "localhost", "internal", "intranet", "corp", "home", "lan", "test", "invalid", "onion"];

export function isBlockedHostname(hostname: string): boolean {
	const host = hostname.toLowerCase().replace(/\.$/, "");
	if (!host) return true;
	if (!host.includes(".")) return true;
	if (host.endsWith(".home.arpa") || host.endsWith(".in-addr.arpa") || host.endsWith(".ip6.arpa")) return true;
	const tld = host.slice(host.lastIndexOf(".") + 1);
	return BLOCKED_TLDS.includes(tld);
}

export function isIpLiteral(hostname: string): boolean {
	const host = hostname.replace(/^\[|\]$/g, "");
	return host.includes(":") || /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
}

/**
 * Accepts "example.com", "example.com/blog", or a full URL, and returns the URL
 * we will actually request. Throws ToolError with a message meant for the
 * visitor.
 */
export function normalizeSiteUrl(input: string): URL {
	const trimmed = input.trim();
	if (!trimmed) throw new ToolError("Enter a domain, like example.com");
	if (/\s/.test(trimmed)) throw new ToolError("That does not look like a domain — remove the spaces and try again.");

	const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

	let url: URL;
	try {
		url = new URL(withScheme);
	} catch {
		throw new ToolError(`Could not read "${trimmed}" as a domain.`);
	}

	if (url.protocol !== "https:" && url.protocol !== "http:") {
		throw new ToolError("Only http and https addresses can be checked.");
	}
	if (url.username || url.password) {
		throw new ToolError("Remove the credentials from the URL and try again.");
	}
	if (isIpLiteral(url.hostname)) {
		throw new ToolError("Enter a domain name rather than an IP address.");
	}
	if (isBlockedHostname(url.hostname)) {
		throw new ToolError(`"${url.hostname}" is not a public domain.`);
	}

	url.hash = "";
	return url;
}
