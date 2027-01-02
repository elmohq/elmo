import { describe, expect, it } from "vitest";
import { computePoolPositions } from "./pools";

describe("computePoolPositions", () => {
	const prompts = [
		{ id: "a", createdAt: new Date("2026-01-01"), premiumModels: ["claude"] },
		{ id: "b", createdAt: new Date("2026-02-01"), premiumModels: [] },
		{ id: "c", createdAt: new Date("2026-03-01"), premiumModels: ["claude", "grok"] },
		{ id: "d", createdAt: new Date("2026-04-01"), premiumModels: ["grok"] },
	];

	it("oldest prompts win the pool after a downgrade", () => {
		const { withinPromptPool } = computePoolPositions(prompts, { maxPrompts: 2, premiumPool: 10 });
		expect([...withinPromptPool].sort()).toEqual(["a", "b"]);
	});

	it("spends one premium slot per model, oldest prompt first", () => {
		const { premiumByPrompt } = computePoolPositions(prompts, { maxPrompts: 4, premiumPool: 10 });
		expect(premiumByPrompt.get("a")).toEqual(["claude"]);
		expect(premiumByPrompt.get("c")).toEqual(["claude", "grok"]);
		expect(premiumByPrompt.get("d")).toEqual(["grok"]);
		expect(premiumByPrompt.has("b")).toBe(false);
	});

	it("keeps the models a part-spent pool still covers rather than stranding a slot", () => {
		// "a" takes the first slot; "c" asks for two and gets its first.
		const { premiumByPrompt } = computePoolPositions(prompts, { maxPrompts: 4, premiumPool: 2 });
		expect(premiumByPrompt.get("a")).toEqual(["claude"]);
		expect(premiumByPrompt.get("c")).toEqual(["claude"]);
		expect(premiumByPrompt.has("d")).toBe(false);
	});

	it("gives premium slots only to prompts that are tracked at all", () => {
		const { premiumByPrompt } = computePoolPositions(prompts, { maxPrompts: 1, premiumPool: 10 });
		expect([...premiumByPrompt.keys()]).toEqual(["a"]);
	});

	it("null maxPrompts means everything is in the pool", () => {
		const { withinPromptPool, premiumByPrompt } = computePoolPositions(prompts, {
			maxPrompts: null,
			premiumPool: 10,
		});
		expect(withinPromptPool.size).toBe(4);
		expect([...premiumByPrompt.keys()].sort()).toEqual(["a", "c", "d"]);
	});

	it("creation-time ties break by id so the ordering is total", () => {
		const tied = [
			{ id: "z", createdAt: new Date("2026-01-01"), premiumModels: [] },
			{ id: "y", createdAt: new Date("2026-01-01"), premiumModels: [] },
		];
		const { withinPromptPool } = computePoolPositions(tied, { maxPrompts: 1, premiumPool: 0 });
		expect([...withinPromptPool]).toEqual(["y"]);
	});
});
