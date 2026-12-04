import { authClient } from "@workspace/lib/auth/client";
import { resetCrispSession } from "@/lib/crisp";
import { resetPostHog } from "@/lib/posthog";

export function signOut(): void {
	authClient.signOut({
		fetchOptions: {
			onSuccess: () => {
				resetPostHog();
				resetCrispSession();
				window.location.href = "/auth/logout";
			},
		},
	});
}
