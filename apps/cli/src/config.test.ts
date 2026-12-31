import { describe, expect, it } from "vitest";
import { buildEnvFile, parseEnvFile, updateEnvFile } from "./config.js";

function assignment(value: string): string | undefined {
	return buildEnvFile({ DATABASE_URL: value }, "1.0.0")
		.split("\n")
		.find((line) => line.startsWith("DATABASE_URL="));
}

describe("buildEnvFile", () => {
	it("single-quotes values with a dollar sign so Docker Compose doesn't expand them", () => {
		expect(assignment("postgres://elmo:pa$word@db.example.com/elmo")).toBe(
			"DATABASE_URL='postgres://elmo:pa$word@db.example.com/elmo'",
		);
		expect(assignment('pa$word "two" #3')).toBe("DATABASE_URL='pa$word \"two\" #3'");
	});

	it("escapes the dollar sign when the value can't be single-quoted", () => {
		expect(assignment("it's$5")).toBe('DATABASE_URL="it\'s\\$5"');
		expect(assignment("pa$word\\")).toBe('DATABASE_URL="pa\\$word\\\\"');
	});

	it.each([
		"postgres://elmo:pa$word@db.example.com/elmo",
		"it's$5",
		"pa$word\\",
		"it's$5\\",
		'pa$word "two" #3',
		'it\'s \\new "$5"',
		"two words\\",
		"line one\nline $two",
		"",
	])("reads back %j unchanged, along with the value after it", (value) => {
		const env = { DATABASE_URL: value, OPENAI_API_KEY: "two words" };

		expect(parseEnvFile(buildEnvFile(env, "1.0.0"))).toEqual(env);
	});

	it("leaves plain values unquoted and quotes values with spaces", () => {
		expect(assignment("sk-abc123")).toBe("DATABASE_URL=sk-abc123");
		expect(assignment("two words")).toBe('DATABASE_URL="two words"');
		expect(assignment("")).toBe('DATABASE_URL=""');
	});
});

describe("parseEnvFile", () => {
	it("reads hand-edited files", () => {
		const contents = [
			"# COMMENTED=out",
			"export EXPORTED=yes",
			"  SPACED = padded value  # note",
			"SINGLE='a # b' # note",
			"EMPTY=",
			"REPEATED=first",
			"REPEATED=second",
		].join("\r\n");

		expect(parseEnvFile(contents)).toEqual({
			EXPORTED: "yes",
			SPACED: "padded value",
			SINGLE: "a # b",
			EMPTY: "",
			REPEATED: "second",
		});
	});
});

describe("updateEnvFile", () => {
	const existing = [
		"# my notes",
		"DATABASE_URL=postgres://elmo:pa$$word@db/elmo",
		`REDIS_URL=redis://$\{REDIS_HOST}:6379`,
		`OPENAI_API_KEY="it's\\$5"`,
		"OLD_KEY=old",
		"",
	].join("\n");

	it("adds a key without touching the values already there", () => {
		const env = { ...parseEnvFile(existing), TYPESAFE_API_KEY: "ts$key" };

		expect(updateEnvFile(existing, env)).toBe(`${existing}TYPESAFE_API_KEY='ts$key'\n`);
	});

	it("adds a key to a file with no trailing newline", () => {
		expect(updateEnvFile("A=1", { A: "1", B: "2" })).toBe("A=1\nB=2\n");
	});

	it("rewrites only the value that changed", () => {
		const env = { ...parseEnvFile(existing), OLD_KEY: "it's$new" };

		expect(updateEnvFile(existing, env)).toBe(existing.replace("OLD_KEY=old", () => `OLD_KEY="it's\\$new"`));
	});

	it("removes a key that was dropped", () => {
		const { OLD_KEY: _, ...env } = parseEnvFile(existing);

		expect(parseEnvFile(updateEnvFile(existing, env))).toEqual(env);
	});
});
