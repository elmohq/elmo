import { IconArrowRight, IconCloud } from "@tabler/icons-react";
import { cloudSignupUrl } from "@workspace/config/referrals";
import { buttonVariants } from "@workspace/ui/components/button";
import { useDeploymentFeatures } from "@/hooks/use-deployment-features";
import { m } from "@/paraglide/messages.js";

const SIGNUP_URL = cloudSignupUrl("demo-header");

export function DemoSignupCta() {
	if (!useDeploymentFeatures()?.promotesCloud) return null;

	return (
		<a
			href={SIGNUP_URL}
			target="_blank"
			rel="noopener"
			className={buttonVariants({ variant: "secondary", size: "sm" })}
		>
			<IconCloud />
			{m.demo_signup_cta_track_your_brand()}
			<IconArrowRight />
		</a>
	);
}
