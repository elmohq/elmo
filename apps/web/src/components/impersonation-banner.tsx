import { IconUserScan } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { authClient } from "@workspace/lib/auth/client";
import { Button } from "@workspace/ui/components/button";
import { Spinner } from "@workspace/ui/components/spinner";
import { useState } from "react";
import { RichMessage } from "@/components/rich-message";
import { viewerQuery } from "@/lib/viewer/queries";
import { m } from "@/paraglide/messages.js";

export function ImpersonationBanner() {
	const { data: viewer } = useQuery({ ...viewerQuery, enabled: false });
	const [stopping, setStopping] = useState(false);
	const [error, setError] = useState<string | null>(null);

	if (!viewer?.impersonating) return null;
	const { user } = viewer.session;
	const label = user.email || user.name || m.impersonation_banner_another_user();

	const stop = async () => {
		setStopping(true);
		setError(null);
		const result = await authClient.admin.stopImpersonating();
		if (result.error) {
			setError(result.error.message || m.impersonation_banner_couldnt_stop_impersonating());
			setStopping(false);
			return;
		}
		window.location.assign("/admin/users");
	};

	return (
		<div
			role="status"
			className="fixed top-2 right-2 z-50 flex max-w-[calc(100vw-1rem)] items-center sm:right-auto sm:left-1/2 sm:-translate-x-1/2 gap-3 rounded-full border border-amber-500/40 bg-amber-50 py-1 pr-1 pl-3 text-sm text-amber-900 shadow-lg"
		>
			<IconUserScan className="size-4 shrink-0" />
			<span className={error ? "truncate" : "hidden truncate sm:inline"}>
				{error ?? (
					<RichMessage
						message={m.impersonation_banner_viewing_as_user}
						inputs={{ user: label }}
						tags={{ user: (children) => <strong className="font-medium">{children}</strong> }}
					/>
				)}
			</span>
			<Button
				size="sm"
				variant="outline"
				onClick={stop}
				disabled={stopping}
				className="shrink-0 cursor-pointer rounded-full bg-white"
			>
				{stopping && <Spinner />}
				{m.impersonation_banner_stop_impersonating()}
			</Button>
		</div>
	);
}
