import { describe, expect, it } from "vitest";
import { bookDemoUrl, cloudAppUrl, cloudPricingUrl, cloudSignupUrl, demoSiteUrl, marketingUrl } from "./referrals";

/**
 * The contract every one of these has to keep: land on the right page, and say
 * where the click came from. A link that quietly drops its ref still works, so
 * only a test notices.
 */
describe("referral links", () => {
	const builders = {
		marketing: () => marketingUrl("/docs", "cli"),
		app: () => cloudAppUrl("cli"),
		signup: () => cloudSignupUrl("cli"),
		pricing: () => cloudPricingUrl("cli"),
		demo: () => bookDemoUrl("cli"),
		liveDemo: () => demoSiteUrl("cli"),
	};

	it.each(Object.entries(builders))("%s carries the source", (_name, build) => {
		expect(new URL(build()).searchParams.get("ref")).toBe("cli");
	});

	it("points each destination at its own page", () => {
		expect(marketingUrl("/docs", "cloud-signin")).toBe("https://www.elmohq.com/docs?ref=cloud-signin");
		expect(cloudAppUrl("marketing-cta")).toBe("https://app.elmohq.com/?ref=marketing-cta");
		expect(cloudSignupUrl("cloud-signin")).toBe("https://app.elmohq.com/auth/register?ref=cloud-signin");
		expect(cloudPricingUrl("cloud-signin")).toBe("https://www.elmohq.com/pricing?ref=cloud-signin");
		expect(bookDemoUrl("cloud-signin")).toBe("https://www.elmohq.com/demo?ref=cloud-signin");
		expect(demoSiteUrl("cloud-signin")).toBe("https://demo.elmohq.com/?ref=cloud-signin");
		expect(demoSiteUrl("marketing-demo-frame", "/app/org/acme/brand/acme/citations")).toBe(
			"https://demo.elmohq.com/app/org/acme/brand/acme/citations?ref=marketing-demo-frame",
		);
	});

	it("carries a website to prefill alongside the source", () => {
		const link = new URL(cloudAppUrl("marketing-checker", "acme.com"));
		expect(link.searchParams.get("ref")).toBe("marketing-checker");
		expect(link.searchParams.get("website")).toBe("acme.com");
	});
});
