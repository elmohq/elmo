import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { cdnProxyConfig, PLAUSIBLE_PROXIES } from "@workspace/config/cdn-proxy";
import { embedBinaries } from "@workspace/og/vite-plugin";
import { fumadocsMdx } from "fumadocs-mdx/vite";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import pkg from "./package.json" with { type: "json" };

const cdnProxies = cdnProxyConfig(PLAUSIBLE_PROXIES);

const tslibEsm = fileURLToPath(import.meta.resolve("tslib/tslib.es6.mjs"));

export default defineConfig({
	server: {
		port: 3001,
	},
	define: {
		// Injected from this package's manifest, which shares the fixed
		// workspace release version, so version badges auto-update on release.
		__APP_VERSION__: JSON.stringify(pkg.version),
	},
	resolve: {
		tsconfigPaths: true,
		alias: {
			"@/": fileURLToPath(new URL("./src/", import.meta.url)),
			tslib: tslibEsm,
		},
	},
	plugins: [
		embedBinaries(),
		fumadocsMdx(),
		tailwindcss(),
		tanstackStart({
			router: {
				// Route `head`s must read `loaderData`, not data modules, or the data lands in the entry bundle.
				codeSplittingOptions: {
					defaultBehavior: [["loader", "component"], ["errorComponent"], ["notFoundComponent"]],
				},
			},
		}),
		nitro({
			traceDeps: ["@takumi-rs/core"],
			routeRules: cdnProxies.routeRules,
			exportConditions: ["import"],
			alias: {
				tslib: tslibEsm,
			},
			vercel: {
				config: {
					version: 3,
					routes: cdnProxies.vercelRoutes,
					images: {
						sizes: [640, 750, 828, 1080, 1200, 1920, 2048],
						domains: [],
						minimumCacheTTL: 31536000,
						formats: ["image/webp"],
					},
					// Keeps the README repo-activity snapshot warm in Upstash so
					// `/repo-activity.svg` only ever reads cache. Every 15 min stays
					// well under GitHub's 30/min Search API limit (~14 search calls
					// per refresh).
					crons: [{ path: "/api/repo-activity/refresh", schedule: "*/15 * * * *" }],
				},
			},
		}),
		viteReact(),
	],
});
