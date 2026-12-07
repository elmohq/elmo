import { CLOUD_APP_URL } from "@workspace/config/referrals";
import { withAttribution } from "@workspace/config/signup-attribution";
import { currentAttribution, rememberAttribution } from "@workspace/ui/lib/attribution";
import { onAnalyticsConsent } from "@workspace/ui/lib/cookie-consent";

const EVENTS = ["pointerdown", "click"] as const;

const originalHrefs = new WeakMap<HTMLAnchorElement, string>();

function forward(event: Event): void {
	const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
	if (!(anchor instanceof HTMLAnchorElement) || anchor.origin !== CLOUD_APP_URL) return;
	const original = originalHrefs.get(anchor) ?? anchor.href;
	const href = withAttribution(original, currentAttribution("sessionStorage"));
	if (href === anchor.href) return;
	originalHrefs.set(anchor, original);
	anchor.href = href;
}

function undecorate(): void {
	for (const anchor of document.querySelectorAll("a[href]")) {
		if (!(anchor instanceof HTMLAnchorElement)) continue;
		const original = originalHrefs.get(anchor);
		if (original === undefined) continue;
		anchor.href = original;
		originalHrefs.delete(anchor);
	}
}

function listen(on: boolean): void {
	for (const type of EVENTS) {
		if (on) document.addEventListener(type, forward, { capture: true });
		else document.removeEventListener(type, forward, { capture: true });
	}
}

export function forwardAttributionToApp(consentRequired: boolean): () => void {
	const stopRemembering = rememberAttribution("sessionStorage", consentRequired);
	const stopWatchingConsent = onAnalyticsConsent(consentRequired, (allowed) => {
		listen(allowed);
		if (!allowed) undecorate();
	});
	return () => {
		stopRemembering();
		stopWatchingConsent();
		listen(false);
	};
}
