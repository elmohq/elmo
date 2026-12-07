import { DEFAULT_MARKET } from "@workspace/config/markets";
import { parseScrapeTargets } from "@workspace/config/scrape-targets";
import { describe, expect, it } from "vitest";
import { countryToSend, describeCountryHandling, sentCountry } from "./index";

const target = (spec: string) => parseScrapeTargets(spec)[0];

describe("describeCountryHandling", () => {
	it("says when a target can be told the country", () => {
		expect(describeCountryHandling(target("chatgpt:cloro:online"), "DE")).toBe("localized");
	});

	it("runs a model called without web search anywhere, since its answer has no location", () => {
		expect(describeCountryHandling(target("claude:anthropic-api:claude-sonnet-5"), "DE")).toBe("location-free");
	});

	it("localizes a model's own web search when its API takes a location", () => {
		expect(describeCountryHandling(target("claude:anthropic-api:claude-sonnet-5:online"), "DE")).toBe("localized");
		expect(describeCountryHandling(target("chatgpt:openai-api:gpt-5-mini:online"), "DE")).toBe("localized");
	});

	it("still runs a target that can't be told the country, on its provider's default", () => {
		const grounded = target("perplexity:openrouter:perplexity/sonar:online");
		expect(describeCountryHandling(grounded, "DE")).toBe("provider-default");
		expect(countryToSend(grounded, "DE")).toBe(DEFAULT_MARKET.country);
	});

	it("falls back only for the countries a provider's surface leaves out", () => {
		const bing = target("bing-ai-mode:cloro:online");
		expect(countryToSend(bing, "KR")).toBe(DEFAULT_MARKET.country);
		expect(countryToSend(bing, "JP")).toBe("JP");
	});

	it("does not vouch for a BrightData collector named by a custom dataset id", () => {
		expect(describeCountryHandling(target("chatgpt:brightdata:online"), "DE")).toBe("localized");
		expect(describeCountryHandling(target("chatgpt:brightdata:gd_custom123:online"), "DE")).toBe("provider-default");
	});
});

describe("sentCountry", () => {
	it("records the country only where the provider was given it", () => {
		expect(sentCountry(target("chatgpt:searchapi:online"), "DE")).toBe("DE");
		expect(sentCountry(target("claude:anthropic-api:claude-sonnet-5"), "DE")).toBeNull();
	});

	it("claims no country for a provider answering from its own default", () => {
		expect(sentCountry(target("bing-ai-mode:searchapi:online"), DEFAULT_MARKET.country)).toBeNull();
	});
});
