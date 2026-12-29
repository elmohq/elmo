import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert";
import { AlertTriangle } from "lucide-react";
import { formatRelative } from "@/lib/admin/format";
import { m } from "@/paraglide/messages";

const STALE_AFTER_MS = 15 * 60_000;

export function WorkerNotice({ lastCheckAt, now }: { lastCheckAt: string | null; now: number }) {
	if (lastCheckAt && now - new Date(lastCheckAt).getTime() < STALE_AFTER_MS) return null;
	return (
		<Alert variant="destructive">
			<AlertTriangle />
			<AlertTitle>
				{lastCheckAt ? m.worker_check_stale({ ago: formatRelative(lastCheckAt, now) }) : m.worker_never_checked()}
			</AlertTitle>
			<AlertDescription>{m.worker_check_stale_detail()}</AlertDescription>
		</Alert>
	);
}
