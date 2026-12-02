import { cloudSignupUrl } from "@workspace/config/referrals";
import { useDeploymentFeatures } from "@/hooks/use-deployment-features";
import { READ_ONLY_REFUSED } from "@/lib/read-only-errors";
import { m } from "@/paraglide/messages.js";

const SIGNUP_URL = cloudSignupUrl("demo-read-only");

export function WriteErrorMessage({ message }: { message: string }) {
	const promotesCloud = useDeploymentFeatures()?.promotesCloud;
	if (message !== READ_ONLY_REFUSED || !promotesCloud) return <>{message}</>;

	return (
		<span>
			{m.write_error_message_the_demo_is_read_only_track()}{" "}
			<a href={SIGNUP_URL} target="_blank" rel="noopener" className="font-medium underline underline-offset-4">
				{m.write_error_message_elmo_cloud()}
			</a>
			.
		</span>
	);
}
