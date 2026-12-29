import type { CaptureResult } from "posthog-js";
import { describe, expect, it } from "vitest";
import { createSelfHostedScrubber } from "../self-hosted-telemetry";

const PATTERN = "/app/org/$org/brand/$brand";
const PAGE = "https://elmo.example.com/app/org/acme/brand/acme-shoes?q=acme#top";

const scrub = createSelfHostedScrubber("elmo.example.com", (pathname) =>
	pathname === "/app/org/acme/brand/acme-shoes" ? PATTERN : "/unknown",
);

function capture(event: Partial<CaptureResult>): CaptureResult {
	return scrub({ uuid: "id", event: "$pageview", properties: {}, ...event }) as CaptureResult;
}

describe("createSelfHostedScrubber", () => {
	it("replaces page addresses with route patterns wherever they appear", () => {
		const result = capture({
			properties: {
				$current_url: PAGE,
				$pathname: "/app/org/acme/brand/acme-shoes",
				$heatmap_data: { [PAGE]: [{ x: 1 }] },
			},
			$set_once: { $initial_current_url: PAGE },
		});

		expect(result.properties).toEqual({
			$current_url: PATTERN,
			$pathname: PATTERN,
			$heatmap_data: { [PATTERN]: [{ x: 1 }] },
		});
		expect(result.$set_once).toEqual({ $initial_current_url: PATTERN });
	});

	it("removes hostnames, titles, and other sites' addresses", () => {
		const { properties } = capture({
			properties: {
				$host: "elmo.example.com",
				$initial_host: "elmo.example.com",
				$referrer: "https://sso.example.com/",
				$referring_domain: "sso.example.com",
				title: "Acme Shoes",
				$external_click_url: "https://news.example.org/acme",
				$some_url: "https://news.example.org/acme",
			},
		});

		expect(properties).toEqual({});
	});

	it("keeps which element was clicked but not its text or identifying attributes", () => {
		const { properties } = capture({
			properties: {
				$el_text: "Acme Shoes",
				$elements: [
					{ tag_name: "a", $el_text: "Acme Shoes", attr__class: "nav", "attr__aria-label": "Acme", nth_child: 2 },
				],
				$elements_chain:
					'a.nav:attr__aria-label="Acme \\"Shoes\\""attr__class="nav"attr__href="/app/org/acme/brand/acme-shoes"attr_id="acme"href="/app/org/acme/brand/acme-shoes"nth-child="2"text="Acme Shoes";body:nth-child="1"',
			},
		});

		expect(properties).toEqual({
			$elements: [{ tag_name: "a", attr__class: "nav", nth_child: 2 }],
			$elements_chain: `a.nav:attr__class="nav"attr__href="${PATTERN}"href="${PATTERN}"nth-child="2";body:nth-child="1"`,
		});
	});

	it("leaves usage and browser details alone", () => {
		const properties = { added: 2, has_website: true, $browser: "Chrome", $referrer: "$direct", ref: "newsletter" };

		expect(capture({ event: "prompts_updated", properties })).toMatchObject({ event: "prompts_updated", properties });
	});
});
