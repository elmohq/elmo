/**
 * A path answered by a third-party origin without running our server code. On
 * Vercel it becomes a CDN rewrite; other hosts proxy it in-process through Nitro.
 */
export interface CdnProxy {
	path: string;
	to: string;
	/** Let Vercel's CDN cache the origin's responses as its Cache-Control allows. */
	cache?: boolean;
	/** Response headers to add, since our app's own headers never see these responses. */
	headers?: Record<string, string>;
}

// Proxied origins are third parties; a visitor's session must never reach them.
const PRIVATE_REQUEST_HEADERS = ["cookie", "authorization"];

export function cdnProxyConfig(proxies: CdnProxy[]) {
	return {
		routeRules: Object.fromEntries(
			proxies.map(({ path, to, headers }) => [
				path,
				{ headers, proxy: { to, filterHeaders: PRIVATE_REQUEST_HEADERS } },
			]),
		),
		// Nitro only emits CDN rewrites for proxies without header filtering, so the
		// Vercel routes are spelled out here; they're placed ahead of Nitro's own.
		vercelRoutes: proxies.map(({ path, to, cache, headers }) => ({
			src: path,
			dest: to,
			transforms: PRIVATE_REQUEST_HEADERS.map((key) => ({
				type: "request.headers",
				op: "delete",
				target: { key },
			})),
			// Projects created before April 2026 don't cache external rewrites unless asked.
			...((cache || headers) && {
				headers: { ...headers, ...(cache && { "x-vercel-enable-rewrite-caching": "1" }) },
			}),
		})),
	};
}

export const PLAUSIBLE_PROXIES: CdnProxy[] = [
	{ path: "/api/plausible/event", to: "https://plausible.io/api/event" },
	{ path: "/api/plausible/js/script", to: "https://plausible.io/js/script.js", cache: true },
];
