import { defineConfig } from "@inlang/paraglide-js";

export default defineConfig({
	strategy: ["custom-document", "cookie", "preferredLanguage", "baseLocale"],
	// The REST API, MCP, and OAuth metadata answer in English whatever the caller's
	// cookies or Accept-Language say, and shouldn't pick up a Vary header or a redirect.
	routeStrategies: [
		{ match: "/api/:path(.*)?", exclude: true },
		{ match: "/.well-known/:path(.*)?", exclude: true },
	],
	lazyUrlPatternPolyfill: true,
	emitTsDeclarations: true,
});
