import { cleanAndValidateDomain } from "@workspace/lib/citations/domain-categories";
import { m } from "@/paraglide/messages.js";

export type WebsiteValidationResult = { isValid: true; formattedUrl: string } | { isValid: false; error: string };

/**
 * Validate a user-entered brand website. Accepts either a bare domain
 * (`example.com`) or a full URL, and keeps the path, query, and hash: pointing
 * a brand at `https://www.nike.com/golf` is how a sub-brand gets analyzed from
 * its own section of a larger site. Everything that tracks mentions and
 * citations reduces this to its hostname, so the tracked domain is unchanged
 * either way.
 *
 * Credentials are dropped — this value is handed to the page fetcher.
 */
export function validateWebsiteUrl(input: string): WebsiteValidationResult {
	if (!input || input.trim() === "") {
		return { isValid: false, error: m.brand_website_website_url_is_required() };
	}
	let candidate = input.trim();
	if (!candidate.startsWith("http://") && !candidate.startsWith("https://")) {
		candidate = `https://${candidate}`;
	}
	let urlObj: URL;
	try {
		urlObj = new URL(candidate);
	} catch {
		return { isValid: false, error: m.brand_website_please_enter_a_valid_website_url() };
	}
	if (!cleanAndValidateDomain(urlObj.hostname)) {
		return { isValid: false, error: m.brand_website_website_url_must_have_a_valid() };
	}
	urlObj.username = "";
	urlObj.password = "";
	return { isValid: true, formattedUrl: urlObj.toString() };
}
