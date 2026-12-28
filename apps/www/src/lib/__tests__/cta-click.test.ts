import { bookDemoUrl, cloudAppUrl, cloudLoginUrl, cloudSignupUrl, demoSiteUrl } from "@workspace/config/referrals";
import { describe, expect, it } from "vitest";
import { ctaClickFor } from "../cta-click";

describe("ctaClickFor", () => {
	it.each([
		["cloud-signup", cloudAppUrl("marketing-nav")],
		["cloud-signup", cloudSignupUrl("marketing-nav")],
		["cloud-login", cloudLoginUrl("marketing-nav")],
		["live-demo", demoSiteUrl("marketing-nav", "/app")],
		["book-demo", bookDemoUrl("marketing-nav")],
	])("reports a %s link with its source", (destination, href) => {
		expect(ctaClickFor(href)).toEqual({ destination, source: "marketing-nav" });
	});

	it.each([
		["a partner link with its own ref", "https://olostep.com/?ref=elmo"],
		["an untagged cloud link", "https://app.elmohq.com/"],
		["an ordinary page", "https://www.elmohq.com/pricing?ref=cloud-signin"],
		["a mailto link", "mailto:hello@elmohq.com"],
		["an unparseable link", "https://"],
	])("ignores %s", (_name, href) => {
		expect(ctaClickFor(href)).toBeNull();
	});
});
