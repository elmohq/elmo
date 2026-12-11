import { useRouteContext } from "@tanstack/react-router";
import { legalUrl } from "@workspace/config/legal";
import type { ClientConfig } from "@workspace/config/types";
import { cn } from "@workspace/ui/lib/utils";
import { RichMessage } from "@/components/rich-message";
import { m } from "@/paraglide/messages";

/**
 * The "by doing this you agree to…" line under a signup or checkout action.
 *
 * Elmo Cloud only: a self-hosted instance creates no agreement with us, and a
 * whitelabel one runs under its operator's agreements.
 */
const CONSENT_MESSAGES = {
	google: m.consent_continuing_with_google,
	register: m.consent_creating_account,
	subscribe: m.consent_subscribing,
};

export function LegalConsentNotice({
	action,
	className,
}: {
	action: keyof typeof CONSENT_MESSAGES;
	className?: string;
}) {
	const context = useRouteContext({ strict: false }) as { clientConfig?: ClientConfig };
	if (context.clientConfig?.mode !== "cloud") return null;

	const linkClass = "underline underline-offset-2 hover:text-foreground";

	return (
		<p className={cn("text-center text-xs text-muted-foreground", className)}>
			<RichMessage
				message={CONSENT_MESSAGES[action]}
				tags={{
					terms: (children) => (
						<a href={legalUrl("terms")} target="_blank" rel="noreferrer" className={linkClass}>
							{children}
						</a>
					),
					privacy: (children) => (
						<a href={legalUrl("privacy")} target="_blank" rel="noreferrer" className={linkClass}>
							{children}
						</a>
					),
				}}
			/>
		</p>
	);
}
