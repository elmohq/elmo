export type DomainInputResult = { ok: true; domain: string; host: string } | { ok: false; error: string };

const PRIVATE_SUFFIXES = [
	"localhost",
	"local",
	"internal",
	"intranet",
	"lan",
	"home",
	"corp",
	"home.arpa",
	"test",
	"example",
	"invalid",
	"onion",
];

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

export function parseDomainInput(input: string): DomainInputResult {
	const trimmed = input.trim().toLowerCase();
	if (!trimmed) return { ok: false, error: "Enter your website's domain." };
	if (trimmed.length > 300) return { ok: false, error: "That doesn't look like a domain." };

	let hostname: string;
	try {
		const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`);
		if (url.protocol !== "http:" && url.protocol !== "https:") {
			return { ok: false, error: "Enter a website domain, like acme.com." };
		}
		hostname = url.hostname.replace(/\.$/, "");
	} catch {
		return { ok: false, error: "That doesn't look like a domain. Try something like acme.com." };
	}

	if (isIpLiteral(hostname)) return { ok: false, error: "Enter a domain name rather than an IP address." };

	const labels = hostname.split(".");
	const tld = labels.at(-1) ?? "";
	if (
		labels.length < 2 ||
		hostname.length > 253 ||
		!labels.every((label) => LABEL.test(label)) ||
		!/^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/.test(tld)
	) {
		return { ok: false, error: "That doesn't look like a domain. Try something like acme.com." };
	}
	if (PRIVATE_SUFFIXES.some((suffix) => hostname === suffix || hostname.endsWith(`.${suffix}`))) {
		return { ok: false, error: "That domain isn't reachable on the public internet." };
	}

	return { ok: true, domain: hostname.replace(/^www\./, ""), host: hostname };
}

function isIpLiteral(hostname: string): boolean {
	return hostname.startsWith("[") || /^\d+(\.\d+){0,3}$/.test(hostname) || parseIpv4(hostname) !== null;
}

function parseIpv4(address: string): number[] | null {
	const parts = address.split(".");
	if (parts.length !== 4) return null;
	const octets = parts.map((part) => (/^\d{1,3}$/.test(part) ? Number(part) : Number.NaN));
	return octets.every((octet) => octet >= 0 && octet <= 255) ? octets : null;
}
