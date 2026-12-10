import got from "got";
import { globalHttpAgent, globalHttpsAgent } from "request-filtering-agent";

export interface ExternalResponse {
	status: number;
	headers: Record<string, string | string[] | undefined>;
	body: string;
}

/**
 * Fetches a URL that came from outside Elmo, refusing to connect to private or internal addresses, after redirects too.
 * Reads at most `maxBytes` of the body, so an endless response can't exhaust memory.
 */
export async function fetchExternal(
	url: string,
	options: { headers?: Record<string, string>; signal?: AbortSignal; maxBytes: number },
): Promise<ExternalResponse> {
	const stream = got.stream(url, {
		agent: { http: globalHttpAgent, https: globalHttpsAgent },
		headers: options.headers,
		signal: options.signal,
		retry: { limit: 0 },
		throwHttpErrors: false,
	});
	const response: ExternalResponse = { status: 0, headers: {}, body: "" };
	stream.on("response", ({ statusCode, headers }) => Object.assign(response, { status: statusCode, headers }));
	const chunks: Buffer[] = [];
	let size = 0;
	for await (const chunk of stream) {
		chunks.push(chunk);
		size += chunk.length;
		if (size >= options.maxBytes) break;
	}
	response.body = Buffer.concat(chunks).subarray(0, options.maxBytes).toString("utf8");
	return response;
}
