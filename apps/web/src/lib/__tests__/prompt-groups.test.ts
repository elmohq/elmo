import { describe, expect, it } from "vitest";
import { foldVariantGroups } from "../prompt-groups";

const prompt = (
	id: string,
	groupId: string,
	value: string,
	createdAt: string,
	runs: { totalRuns?: number; brandMentionedRuns?: number; citations?: number } = {},
) => ({
	id,
	groupId,
	value,
	createdAt,
	totalRuns: runs.totalRuns ?? 0,
	brandMentionedRuns: runs.brandMentionedRuns ?? 0,
	competitorRuns: 0,
	weightedMentions: (runs.brandMentionedRuns ?? 0) * 2,
	citations: runs.citations ?? 0,
	firstEvaluatedAt: runs.totalRuns ? createdAt : null,
});

describe("foldVariantGroups", () => {
	it("shows a group as its parent even when a variant is older or listed first", () => {
		const [card, ...rest] = foldVariantGroups([
			prompt("child", "parent", "an older variant", "2026-01-01"),
			prompt("parent", "parent", "the parent", "2026-02-01"),
		]);
		expect(rest).toEqual([]);
		expect(card.id).toBe("parent");
		expect(card.value).toBe("the parent");
		expect(card.memberIds.sort()).toEqual(["child", "parent"]);
	});

	it("shows the oldest variant when the parent was filtered out", () => {
		const [card] = foldVariantGroups([
			prompt("newer", "parent", "newer variant", "2026-03-01"),
			prompt("older", "parent", "older variant", "2026-02-01"),
		]);
		expect(card.value).toBe("older variant");
	});

	it("sums visibility across the group's variants", () => {
		const [card] = foldVariantGroups([
			prompt("parent", "parent", "the parent", "2026-01-01", { totalRuns: 10, brandMentionedRuns: 10, citations: 2 }),
			prompt("child", "parent", "a variant", "2026-01-02", { totalRuns: 10, brandMentionedRuns: 0, citations: 3 }),
		]);
		expect(card.totalRuns).toBe(20);
		expect(card.brandMentionPct).toBe(50);
		expect(card.citations).toBe(5);
	});

	it("keeps prompts from different groups apart, most visible first", () => {
		const cards = foldVariantGroups([
			prompt("a", "a", "alpha", "2026-01-01"),
			prompt("b", "b", "beta", "2026-01-01", { totalRuns: 4, brandMentionedRuns: 2 }),
		]);
		expect(cards.map((card) => card.id)).toEqual(["b", "a"]);
	});
});
