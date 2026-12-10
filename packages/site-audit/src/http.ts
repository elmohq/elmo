import {
	BlockedAddressError,
	httpRequest as fetchPublic,
	type HttpRequest,
	type HttpResponse,
} from "@workspace/public-http";

export { BlockedAddressError, type HttpResponse };

/** Audits stay on the public HTTPS site, so other schemes and ports are refused before anything connects. */
export function httpRequest(request: HttpRequest, allowPrivateNetwork = false): Promise<HttpResponse> {
	if (!allowPrivateNetwork) {
		const url = new URL(request.url);
		if (url.protocol !== "https:")
			return Promise.reject(new BlockedAddressError(`Only HTTPS URLs are audited: ${url}`));
		if (url.port && url.port !== "443") {
			return Promise.reject(new BlockedAddressError(`Only the default HTTPS port is audited: ${url}`));
		}
	}
	return fetchPublic(request, { allowPrivateNetwork });
}
