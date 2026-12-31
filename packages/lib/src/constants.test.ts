import { afterEach, describe, expect, it, vi } from "vitest";
import { getProviderConcurrency, getRunsPerPrompt, RUNS_PER_PROMPT_FALLBACK } from "./constants";

const original = process.env.RUNS_PER_PROMPT;

afterEach(() => {
	if (original === undefined) delete process.env.RUNS_PER_PROMPT;
	else process.env.RUNS_PER_PROMPT = original;
});

function withEnv(value: string | undefined): number {
	if (value === undefined) delete process.env.RUNS_PER_PROMPT;
	else process.env.RUNS_PER_PROMPT = value;
	return getRunsPerPrompt();
}

/**
 * Replication multiplies provider spend one-for-one, so a bad value must not
 * quietly become a bigger bill than the operator asked for. Every rejection
 * below falls back to the default rather than to something larger.
 */
describe("getRunsPerPrompt", () => {
	it("keeps the long-standing default when unset", () => {
		expect(withEnv(undefined)).toBe(RUNS_PER_PROMPT_FALLBACK);
		expect(RUNS_PER_PROMPT_FALLBACK).toBe(5);
	});

	it("takes an operator's value", () => {
		expect(withEnv("1")).toBe(1);
		expect(withEnv("12")).toBe(12);
	});

	it("refuses a value that would run nothing", () => {
		// Zero would stop tracking altogether, which no one sets on purpose.
		expect(withEnv("0")).toBe(RUNS_PER_PROMPT_FALLBACK);
		expect(withEnv("-3")).toBe(RUNS_PER_PROMPT_FALLBACK);
	});

	it("refuses a fraction, since a run is not divisible", () => {
		expect(withEnv("2.5")).toBe(RUNS_PER_PROMPT_FALLBACK);
	});

	it("refuses junk and an empty value rather than reading them as zero", () => {
		expect(withEnv("lots")).toBe(RUNS_PER_PROMPT_FALLBACK);
		expect(withEnv("")).toBe(RUNS_PER_PROMPT_FALLBACK);
	});
});

describe("getProviderConcurrency", () => {
	afterEach(() => vi.unstubAllEnvs());

	it("takes a positive whole number, and falls back for anything else", () => {
		vi.stubEnv("PROVIDER_CONCURRENCY", "5");
		expect(getProviderConcurrency()).toBe(5);
		for (const value of ["", "0", "-1", "2.5", "lots"]) {
			vi.stubEnv("PROVIDER_CONCURRENCY", value);
			expect(getProviderConcurrency()).toBe(30);
		}
	});
});
