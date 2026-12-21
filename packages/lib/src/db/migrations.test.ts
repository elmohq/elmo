import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const migrationsDir = fileURLToPath(new URL("./migrations", import.meta.url));

describe("SQL migrations", () => {
	it("do not hardcode the public schema prefix", () => {
		const sqlFiles = readdirSync(migrationsDir).filter((file) => file.endsWith(".sql"));
		expect(sqlFiles.length).toBeGreaterThan(0);

		const offending = sqlFiles.filter((file) =>
			readFileSync(new URL(`./migrations/${file}`, import.meta.url), "utf8").includes('"public".'),
		);

		expect(
			offending,
			'Generate migrations with `pnpm --filter @workspace/lib db:generate`, which removes the "public". prefix so they follow search_path',
		).toEqual([]);
	});
});
