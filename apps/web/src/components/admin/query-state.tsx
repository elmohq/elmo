import { Skeleton } from "@workspace/ui/components/skeleton";
import { m } from "@/paraglide/messages";

export function QueryError({ error }: { error: Error }) {
	return (
		<p className="py-4 text-sm text-destructive" role="alert">
			{error.message || m.could_not_load_admin()}
		</p>
	);
}

export function RowSkeletons({ rows, className = "h-12" }: { rows: number; className?: string }) {
	return (
		<div className="space-y-3">
			{Array.from({ length: rows }, (_, row) => row).map((row) => (
				<Skeleton key={row} className={`w-full ${className}`} />
			))}
		</div>
	);
}
