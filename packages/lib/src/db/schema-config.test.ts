import { describe, expect, it } from "vitest";
import { databaseSchema, pgbossSchema, withDatabaseSchema } from "./schema-config";

describe("databaseSchema", () => {
	it("returns undefined when unset or blank", () => {
		expect(databaseSchema({})).toBeUndefined();
		expect(databaseSchema({ DATABASE_SCHEMA: "  " })).toBeUndefined();
	});

	it("returns the trimmed schema name", () => {
		expect(databaseSchema({ DATABASE_SCHEMA: " elmo_app " })).toBe("elmo_app");
	});

	it.each(["1invalid", "bad-schema", "public; DROP TABLE users", "a".repeat(64)])(
		"rejects invalid schema %s",
		(value) => {
			expect(() => databaseSchema({ DATABASE_SCHEMA: value })).toThrow("DATABASE_SCHEMA");
		},
	);
});

describe("pgbossSchema", () => {
	it("defaults to pgboss when unset or blank", () => {
		expect(pgbossSchema({})).toBe("pgboss");
		expect(pgbossSchema({ PGBOSS_SCHEMA: " " })).toBe("pgboss");
	});

	it("returns the configured schema name", () => {
		expect(pgbossSchema({ PGBOSS_SCHEMA: "custom_boss" })).toBe("custom_boss");
	});

	it.each(["1invalid", "bad-schema", "pgboss; DROP SCHEMA public"])("rejects invalid schema %s", (value) => {
		expect(() => pgbossSchema({ PGBOSS_SCHEMA: value })).toThrow("PGBOSS_SCHEMA");
	});
});

describe("withDatabaseSchema", () => {
	it("leaves the connection string unchanged when schema is undefined", () => {
		const url = "postgres://postgres:postgres@localhost:5432/elmo";
		expect(withDatabaseSchema(url, undefined)).toBe(url);
	});

	it("sets search_path in connection options", () => {
		const result = withDatabaseSchema("postgres://postgres:postgres@localhost:5432/elmo", "elmo_schema");
		expect(new URL(result).searchParams.get("options")).toBe("-c search_path=elmo_schema");
	});

	it("preserves existing options when appending search_path", () => {
		const result = withDatabaseSchema(
			"postgres://postgres:postgres@localhost:5432/elmo?options=-c%20lock_timeout%3D50",
			"elmo_schema",
		);
		expect(new URL(result).searchParams.get("options")).toBe("-c lock_timeout=50 -c search_path=elmo_schema");
	});
});
