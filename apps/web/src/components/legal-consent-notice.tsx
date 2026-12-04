import { useRouteContext } from "@tanstack/react-router";
import { legalUrl } from "@workspace/config/legal";
import type { ClientConfig } from "@workspace/config/types";
import { cn } from "@workspace/ui/lib/utils";
import { m } from "@/paraglide/messages.js";

/**
 * The "by doing this you agree to…" line under a signup or checkout action.
 *
 * Elmo Cloud only: a self-hosted instance creates no agreement with us, and a
 * whitelabel one runs under its operator's agreements.
 */
export function LegalConsentNotice({ action, className }: { action: string; className?: string }) {
	const context = useRouteContext({ strict: false }) as { clientConfig?: ClientConfig };
	if (context.clientConfig?.mode !== "cloud") return null;

	const linkClass = "underline underline-offset-2 hover:text-foreground";

	return (
		<p className={cn("text-center text-xs text-muted-foreground", className)}>
			{m.legal_consent_notice_by_you_agree_to_elmos({ action })}{" "}
			<a href={legalUrl("terms")} target="_blank" rel="noreferrer" className={linkClass}>
				{m.legal_consent_notice_terms_of_service()}
			</a>{" "}
			{m.common_and()}{" "}
			<a href={legalUrl("privacy")} target="_blank" rel="noreferrer" className={linkClass}>
				{m.legal_consent_notice_privacy_policy()}
			</a>
			.
		</p>
	);
}
