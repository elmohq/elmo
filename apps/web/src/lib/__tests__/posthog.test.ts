import { afterEach, expect, it, vi } from "vitest";
import { redactUrls } from "../posthog";

afterEach(() => vi.unstubAllGlobals());

it("removes the hostname, slugs, and query from every URL in an event", () => {
	vi.stubGlobal("window", { location: { host: "elmo.example.com" } });
	const url = "https://elmo.example.com/app/org/acme/brand/acme-shoes/visibility?q=acme";

	const event = redactUrls({
		uuid: "id",
		event: "$pageview",
		properties: { $current_url: url, $pathname: "/app/org/acme", $heatmap_data: { [url]: [{ x: 1 }] }, added: 2 },
		$set_once: { $initial_current_url: url },
	});

	const redacted = "https://self-hosted/app/org/$org/brand/$brand/visibility";
	expect(event?.properties).toEqual({
		$current_url: redacted,
		$pathname: "/app/org/$org",
		$heatmap_data: { [redacted]: [{ x: 1 }] },
		added: 2,
	});
	expect(event?.$set_once).toBeUndefined();
});
