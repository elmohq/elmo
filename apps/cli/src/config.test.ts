import { parse } from "dotenv";
import { describe, expect, it } from "vitest";
import { buildEnvFile } from "./config.js";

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

	it("keeps a dollar sign when the file is read back and written again", () => {
		const env = { DATABASE_URL: "postgres://elmo:pa$word@db.example.com/elmo" };
		const reread = parse(buildEnvFile(env, "1.0.0"));

		expect(reread).toEqual(env);
		expect(parse(buildEnvFile(reread, "1.0.1"))).toEqual(env);
	});

	it("leaves plain values unquoted and quotes values with spaces", () => {
		expect(assignment("sk-abc123")).toBe("DATABASE_URL=sk-abc123");
		expect(assignment("two words")).toBe('DATABASE_URL="two words"');
		expect(assignment("")).toBe('DATABASE_URL=""');
	});
});
