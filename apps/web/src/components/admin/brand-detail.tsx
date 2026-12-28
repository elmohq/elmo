import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@workspace/ui/components/dialog";
import { Spinner } from "@workspace/ui/components/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { AlertTriangle, CheckCircle2, Play } from "lucide-react";
import { useState } from "react";
import { QueryError, RowSkeletons } from "@/components/admin/query-state";
import { formatRelative } from "@/lib/admin/format";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { getAdminBrandDetailFn, getLastPromptJobFn, runPromptNowFn } from "@/server/admin";
import type { AdminPromptStatus, AdminTargetStatus } from "@/server/admin-core";

const REFRESH_MS = 30_000;

/** Read live, unlike the table's own statuses, so a prompt just run shows it here first. */
export function BrandDetail({ brandId }: { brandId: string }) {
	const { data, error } = useQuery({
		queryKey: ["admin", "brand", brandId],
		queryFn: () => getAdminBrandDetailFn({ data: { brandId } }),
		refetchInterval: REFRESH_MS,
	});
	if (error) return <QueryError error={error} />;
	if (!data) return <RowSkeletons rows={3} className="h-8" />;

	return (
		<div className="max-h-[480px] overflow-auto">
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead>{m.prompt()}</TableHead>
						{data.targetColumns.map((column) => (
							<TableHead key={column.key}>{column.label}</TableHead>
						))}
						<TableHead>{m.next_run()}</TableHead>
						<TableHead className="text-right">{m.actions()}</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{data.prompts.map((prompt) => (
						<TableRow key={prompt.id} className={prompt.enabled ? "" : "opacity-50"}>
							<TableCell className="max-w-xs truncate" title={prompt.value}>
								{prompt.value}
							</TableCell>
							{data.targetColumns.map((column) => (
								<TableCell key={column.key}>
									<TargetCell target={prompt.targets[column.key]} />
								</TableCell>
							))}
							<TableCell className="text-xs text-muted-foreground">{nextRunText(prompt)}</TableCell>
							<TableCell>
								<div className="flex items-center justify-end gap-1">
									<LastJobDialog promptId={prompt.id} />
									<RunNowButton prompt={prompt} brandId={brandId} />
								</div>
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</div>
	);
}

function TargetCell({ target }: { target?: AdminTargetStatus }) {
	if (!target) return <span className="text-muted-foreground">–</span>;
	const Icon = target.isLate ? AlertTriangle : CheckCircle2;
	return (
		<span className={`flex items-center gap-1 text-xs ${target.isLate ? "text-red-700" : "text-muted-foreground"}`}>
			<Icon className={`size-3 ${target.isLate ? "" : "text-emerald-600"}`} aria-hidden />
			{target.isLate && <span className="sr-only">{m.brand_status_late()}</span>}
			{target.lastRunAt ? formatRelative(target.lastRunAt) : m.never()}
		</span>
	);
}

function nextRunText({ enabled, targets, job }: AdminPromptStatus): string {
	if (!enabled) return m.disabled();
	if (Object.keys(targets).length === 0) return m.not_in_plan();
	if (!job) return m.nothing_queued();
	if (job.state === "active") return m.running_now();
	const when = new Date(job.startAfter).getTime() <= Date.now() ? m.waiting_in_queue() : formatRelative(job.startAfter);
	return job.failedCycles > 0 ? `${m.failed_cycles({ count: job.failedCycles })} · ${when}` : when;
}

function RunNowButton({ prompt, brandId }: { prompt: AdminPromptStatus; brandId: string }) {
	const queryClient = useQueryClient();
	const writeError = useWriteErrorMessage();
	const run = useMutation({
		mutationFn: () => runPromptNowFn({ data: { promptId: prompt.id } }),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin", "brand", brandId] }),
	});
	const isLate = Object.values(prompt.targets).some((target) => target.isLate);
	if (!isLate || prompt.job?.state === "active") return null;
	return (
		<>
			{run.error && (
				<span className="text-xs text-destructive" role="alert">
					{writeError(run.error, m.could_not_run_prompt())}
				</span>
			)}
			<Button
				size="sm"
				variant="outline"
				disabled={run.isPending || run.isSuccess}
				onClick={() => run.mutate()}
				className="cursor-pointer"
			>
				{run.isPending ? <Spinner /> : <Play />}
				{run.isSuccess ? m.queued() : m.run_now()}
			</Button>
		</>
	);
}

function LastJobDialog({ promptId }: { promptId: string }) {
	const [open, setOpen] = useState(false);
	const { data, error, isPending } = useQuery({
		queryKey: ["admin", "last-job", promptId],
		queryFn: () => getLastPromptJobFn({ data: { promptId } }),
		enabled: open,
		staleTime: 0,
	});
	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger render={<Button variant="ghost" size="sm" className="cursor-pointer" />}>
				{m.last_job()}
			</DialogTrigger>
			<DialogContent className="sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>{m.last_job_for_prompt()}</DialogTitle>
				</DialogHeader>
				{error ? (
					<QueryError error={error} />
				) : isPending ? (
					<Spinner />
				) : data ? (
					<pre className="max-h-80 overflow-auto rounded bg-muted p-3 text-xs whitespace-pre-wrap">
						{data.join("\n")}
					</pre>
				) : (
					<p className="text-sm text-muted-foreground">{m.no_finished_job()}</p>
				)}
			</DialogContent>
		</Dialog>
	);
}
