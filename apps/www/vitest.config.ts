import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Separate from vite.config.ts so unit tests don't boot the Start, Nitro, and
// MDX plugins.
export default defineConfig({
	resolve: {
		alias: { "@/": fileURLToPath(new URL("./src/", import.meta.url)) },
	},
	test: {
		include: ["src/**/*.test.ts"],
	},
});
