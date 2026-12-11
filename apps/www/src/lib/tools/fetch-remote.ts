import { fetchPublic, NonPublicAddressError } from "@workspace/lib/public-fetch";
import { isBlockedHostname, isIpLiteral, ToolError } from "./site-url";

const USER_AGENT = "ElmoBot/1.0 (+https://www.elmohq.com/tools)";
const DEFAULT_TIMEOUT_MS = 8_000;
const DEFAULT_MAX_BYTES = 512 * 1024;

export interface RemoteResponse {
	/** The URL that actually served the body, after redirects. */
	url: string;
	status: number;
	ok: boolean;
	contentType: string | null;
	body: string;
	truncated: boolean;
}

function errorCode(error: unknown): string | undefined {
	const cause = error instanceof Error ? (error.cause as { code?: string } | undefined) : undefined;
	return cause?.code;
}

function isNonPublic(error: unknown): boolean {
	return (
		error instanceof NonPublicAddressError || (error instanceof Error && error.cause instanceof NonPublicAddressError)
	);
}

async function readCapped(response: Response, maxBytes: number): Promise<{ body: string; truncated: boolean }> {
	if (!response.body) return { body: "", truncated: false };

	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let received = 0;
	try {
		while (received <= maxBytes) {
			const { done, value } = await reader.read();
			if (done) break;
			chunks.push(value);
			received += value.byteLength;
		}
	} finally {
		await reader.cancel().catch(() => {});
	}

	const bytes = new Uint8Array(received);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	const truncated = received > maxBytes;
	return { body: new TextDecoder("utf-8").decode(truncated ? bytes.subarray(0, maxBytes) : bytes), truncated };
}

function toToolError(error: unknown, hostname: string): ToolError {
	if (isNonPublic(error)) return new ToolError(`"${hostname}" points at a private address, so it cannot be checked.`);
	if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
		return new ToolError(`${hostname} took too long to respond.`);
	}
	if (error instanceof Error && error.message.startsWith("Too many redirects")) {
		return new ToolError(`${hostname} redirected too many times.`);
	}
	const code = errorCode(error);
	if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
		return new ToolError(`Could not resolve "${hostname}". Check the spelling and try again.`);
	}
	return new ToolError(`Could not reach ${hostname}.`);
}

export async function fetchRemoteText(
	target: URL,
	options: { timeoutMs?: number; maxBytes?: number; accept?: string } = {},
): Promise<RemoteResponse> {
	const { timeoutMs = DEFAULT_TIMEOUT_MS, maxBytes = DEFAULT_MAX_BYTES, accept = "*/*" } = options;
	const { hostname } = target;
	if (isIpLiteral(hostname)) throw new ToolError("Enter a domain name rather than an IP address.");
	if (isBlockedHostname(hostname)) throw new ToolError(`"${hostname}" is not a public domain.`);

	let response: Response;
	try {
		response = await fetchPublic(target.toString(), {
			signal: AbortSignal.timeout(timeoutMs),
			headers: { "user-agent": USER_AGENT, accept },
		});
	} catch (error) {
		throw toToolError(error, hostname);
	}

	const { body, truncated } = await readCapped(response, maxBytes);
	return {
		url: response.url || target.toString(),
		status: response.status,
		ok: response.ok,
		contentType: response.headers.get("content-type"),
		body,
		truncated,
	};
}
