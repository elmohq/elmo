import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert";
import { AlertTriangle } from "lucide-react";
import { usePeriodicRender } from "@/hooks/use-periodic-render";
import { formatRelative } from "@/lib/admin/format";
import { m } from "@/paraglide/messages";

const STALE_AFTER_MS = 15 * 60_000;

export function WorkerNotice({ lastCheckAt }: { lastCheckAt: string | null }) {
	usePeriodicRender();
	if (lastCheckAt && Date.now() - new Date(lastCheckAt).getTime() < STALE_AFTER_MS) return null;
	return (
		<Alert variant="destructive">
			<AlertTriangle />
			<AlertTitle>
				{lastCheckAt ? m.worker_check_stale({ ago: formatRelative(lastCheckAt) }) : m.worker_never_checked()}
			</AlertTitle>
			<AlertDescription>{m.worker_check_stale_detail()}</AlertDescription>
		</Alert>
	);
}
