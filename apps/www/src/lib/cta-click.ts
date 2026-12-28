import { CLOUD_APP_URL, DEMO_SITE_URL, MARKETING_SITE_URL } from "@workspace/config/referrals";
import { trackEvent } from "./posthog";

declare global {
	interface Window {
		plausible?: (event: string, options?: { props?: Record<string, string> }) => void;
	}
}

interface CtaClick {
	destination: "cloud-signup" | "cloud-login" | "live-demo" | "book-demo";
	source: string;
}

function ctaDestination({ origin, pathname }: URL): CtaClick["destination"] | null {
	if (origin === CLOUD_APP_URL) return pathname === "/auth/login" ? "cloud-login" : "cloud-signup";
	if (origin === DEMO_SITE_URL) return "live-demo";
	if (origin === MARKETING_SITE_URL && pathname === "/demo") return "book-demo";
	return null;
}

export function ctaClickFor(href: string): CtaClick | null {
	if (!URL.canParse(href)) return null;
	const url = new URL(href);
	const source = url.searchParams.get("ref");
	const destination = ctaDestination(url);
	return source && destination ? { destination, source } : null;
}

/** Works off each link's `ref`, so links written in MDX are counted too. Returns a cleanup. */
export function trackCtaClicks(): () => void {
	const onClick = (event: MouseEvent) => {
		const isMiddleClick = event.type === "auxclick" && event.button === 1;
		if (event.type !== "click" && !isMiddleClick) return;
		const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
		const click = link && ctaClickFor(link.href);
		if (!click) return;
		const props = { destination: click.destination, source: click.source };
		window.plausible?.("CTA Click", { props });
		trackEvent("cta_click", props);
	};
	document.addEventListener("click", onClick, true);
	document.addEventListener("auxclick", onClick, true);
	return () => {
		document.removeEventListener("click", onClick, true);
		document.removeEventListener("auxclick", onClick, true);
	};
}
