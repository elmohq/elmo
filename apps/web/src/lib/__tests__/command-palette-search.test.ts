import { describe, expect, it } from "vitest";
import { indexItems, searchItems } from "@/lib/command-palette/search";

const pages = indexItems([
	{ label: "Overview" },
	{ label: "Visibility" },
	{ label: "Share of Voice" },
	{ label: "Competitors", keywords: ["Settings"] },
	{ label: "Prompts", keywords: ["Settings"] },
	{ label: "View All Brands", keywords: ["switch"] },
	{ label: "best waterproof hiking boots for winter hiking", keywords: ["comparison"] },
	{ label: "Café Société" },
]);

const labels = (query: string, limit = 10) => searchItems(pages, query, limit).map((hit) => hit.item.label);

describe("searchItems", () => {
	it("returns nothing for a blank query", () => {
		expect(labels("   ")).toEqual([]);
	});

	it("ranks a label that starts with the query above one that merely contains it", () => {
		expect(labels("v")).toEqual(["Visibility", "View All Brands", "Share of Voice", "Overview"]);
	});

	it("finds a page by its initials", () => {
		expect(labels("sov")).toEqual(["Share of Voice"]);
	});

	it("finds an item by a keyword that is not in its label", () => {
		expect(labels("switch")).toEqual(["View All Brands"]);
	});

	it("requires every word of the query to match, in any order", () => {
		expect(labels("winter waterproof")).toEqual(["best waterproof hiking boots for winter hiking"]);
		expect(labels("winter sandals")).toEqual([]);
	});

	it("forgives dropped letters in a short label", () => {
		expect(labels("cmptr")).toEqual(["Competitors"]);
	});

	it("does not match letters scattered across a sentence", () => {
		expect(labels("bwhb")).toEqual([]);
	});

	it("ignores case and accents", () => {
		expect(labels("CAFE soc")).toEqual(["Café Société"]);
	});

	it("keeps only the best matches when there are more than the limit", () => {
		expect(labels("s", 2)).toHaveLength(2);
	});
});
