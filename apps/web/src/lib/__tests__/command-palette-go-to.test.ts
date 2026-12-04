import { describe, expect, it } from "vitest";
import { advanceChord, IDLE_CHORD } from "@/lib/command-palette/go-to";

function press(keys: Array<[key: string, at: number]>): Array<string | undefined> {
	let state = IDLE_CHORD;
	return keys.map(([key, at]) => {
		const next = advanceChord(state, key, at);
		state = next.state;
		return next.letter;
	});
}

describe("advanceChord", () => {
	it("reports the letter pressed right after G", () => {
		expect(
			press([
				["g", 0],
				["v", 300],
			]),
		).toEqual([undefined, "v"]);
	});

	it("ignores a letter pressed without G first", () => {
		expect(press([["v", 0]])).toEqual([undefined]);
	});

	it("forgets G after a pause", () => {
		expect(
			press([
				["g", 0],
				["v", 5000],
			]),
		).toEqual([undefined, undefined]);
	});

	it("fires once, so the next letter needs its own G", () => {
		expect(
			press([
				["g", 0],
				["v", 100],
				["c", 200],
			]),
		).toEqual([undefined, "v", undefined]);
	});

	it("does not treat a non-letter key as the second half", () => {
		expect(
			press([
				["g", 0],
				["Shift", 100],
				["v", 200],
			]),
		).toEqual([undefined, undefined, undefined]);
	});

	it("is case-insensitive", () => {
		expect(
			press([
				["G", 0],
				["V", 100],
			]),
		).toEqual([undefined, "v"]);
	});
});
