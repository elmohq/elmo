import type { CaptureResult } from "posthog-js";

// Page text and external addresses can carry brand names, prompts, or scraped responses.
const DROPPED_KEYS = new Set(["title", "$title", "$el_text", "$selected_content", "$external_click_url"]);
const HOST_KEY = /(referrer|referring_domain|host)$/;
const KEPT_ATTRIBUTES = new Set(["class", "href", "type", "role", "data-slot", "data-state"]);

// posthog-js also flattens clicked elements into `tag.class:key="value"key="value";…`
const CHAIN_ATTRIBUTE = /(attr__[^"=]*|attr_id|text|href)="((?:[^"\\]|\\.)*)"/g;

/**
 * Strips what self-hosted telemetry promises not to send: hostnames, page text,
 * and the brand and organization slugs in URLs, which become route patterns.
 */
export function createSelfHostedScrubber(host: string, toRoutePattern: (pathname: string) => string) {
	function scrubString(value: string): string | undefined {
		if (value.startsWith("/")) return toRoutePattern(value.split(/[?#]/)[0]);
		if (!/^https?:\/\//.test(value)) return value;
		const url = URL.canParse(value) ? new URL(value) : null;
		return url?.host === host ? toRoutePattern(url.pathname) : undefined;
	}

	function scrubAttribute(name: string, value: string): string | undefined {
		if (!KEPT_ATTRIBUTES.has(name)) return undefined;
		if (name !== "href") return value;
		return /^(\/|https?:)/.test(value) ? scrubString(value) : undefined;
	}

	function scrubElementsChain(chain: string): string {
		return chain.replace(CHAIN_ATTRIBUTE, (_, key: string, value: string) => {
			const kept = scrubAttribute(key.replace(/^attr__/, ""), value);
			return kept === undefined ? "" : `${key}="${kept}"`;
		});
	}

	function scrubProperty(key: string, value: unknown): unknown {
		if (DROPPED_KEYS.has(key)) return undefined;
		if (HOST_KEY.test(key) && value !== "$direct") return undefined;
		if (key.startsWith("attr__")) return scrubAttribute(key.slice("attr__".length), String(value));
		if (key === "$elements_chain") return scrubElementsChain(String(value));
		return scrub(value);
	}

	function scrub(value: unknown): unknown {
		if (typeof value === "string") return scrubString(value);
		if (Array.isArray(value)) return value.map(scrub).filter((item) => item !== undefined);
		if (value === null || typeof value !== "object" || value instanceof Date) return value;

		const kept: Record<string, unknown> = {};
		for (const [key, child] of Object.entries(value)) {
			const scrubbedKey = scrubString(key);
			const scrubbed = scrubProperty(key, child);
			if (scrubbedKey !== undefined && scrubbed !== undefined) kept[scrubbedKey] = scrubbed;
		}
		return kept;
	}

	return (event: CaptureResult | null): CaptureResult | null => event && (scrub(event) as CaptureResult);
}
