import { describe, expect, it } from "vitest";
import { dataforseoLocationCode, scrapeLocale } from "./locale";

describe("scrapeLocale", () => {
	it("targets a US English audience when nothing is set", () => {
		expect(scrapeLocale({})).toEqual({ country: "US", language: "en" });
	});

	it("accepts a market in any case", () => {
		expect(scrapeLocale({ SCRAPE_COUNTRY: "de", SCRAPE_LANGUAGE: "DE" })).toEqual({ country: "DE", language: "de" });
	});

	it("rejects a country DataForSEO cannot be mapped to", () => {
		expect(() => scrapeLocale({ SCRAPE_COUNTRY: "XX" })).toThrow(/SCRAPE_COUNTRY/);
	});

	it("rejects a language that is not a two-letter code", () => {
		expect(() => scrapeLocale({ SCRAPE_LANGUAGE: "german" })).toThrow(/SCRAPE_LANGUAGE/);
	});
});

describe("dataforseoLocationCode", () => {
	it("matches DataForSEO's published country codes", () => {
		expect(dataforseoLocationCode("US")).toBe(2840);
		expect(dataforseoLocationCode("CH")).toBe(2756);
		expect(dataforseoLocationCode("DE")).toBe(2276);
	});
});
