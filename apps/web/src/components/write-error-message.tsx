import { cloudSignupUrl } from "@workspace/config/referrals";
import { RichMessage } from "@/components/rich-message";
import { useDeploymentFeatures } from "@/hooks/use-deployment-features";
import { readOnlyRefused } from "@/lib/write-errors";
import { m } from "@/paraglide/messages.js";

const SIGNUP_URL = cloudSignupUrl("demo-read-only");

export function WriteErrorMessage({ message }: { message: string }) {
	const promotesCloud = useDeploymentFeatures()?.promotesCloud;
	if (message !== readOnlyRefused() || !promotesCloud) return <>{message}</>;

	return (
		<span>
			<RichMessage
				message={m.write_error_message_demo_is_read_only}
				tags={{
					signup: (children) => (
						<a href={SIGNUP_URL} target="_blank" rel="noopener" className="font-medium underline underline-offset-4">
							{children}
						</a>
					),
				}}
			/>
		</span>
	);
}
