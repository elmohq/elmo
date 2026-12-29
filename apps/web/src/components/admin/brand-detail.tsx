import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@workspace/ui/components/dialog";
import { Spinner } from "@workspace/ui/components/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { Play } from "lucide-react";
import { useState } from "react";
import { QueryError, RowSkeletons } from "@/components/admin/query-state";
import { formatRelativeShort } from "@/lib/admin/format";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { getAdminBrandDetailFn, getLastPromptJobFn, runPromptNowFn } from "@/server/admin";
import type { AdminPromptStatus, AdminTargetStatus } from "@/server/admin-core";

const REFRESH_MS = 30_000;

export function BrandDetail({ brandId }: { brandId: string }) {
	const { data, error, dataUpdatedAt } = useQuery({
		queryKey: ["admin", "brand", brandId],
		queryFn: () => getAdminBrandDetailFn({ data: { brandId } }),
		refetchInterval: REFRESH_MS,
	});
	if (!data) return error ? <QueryError error={error} /> : <RowSkeletons rows={3} className="h-8" />;

	return (
		<>
			{error && <QueryError error={error} />}
			{data.platformError && (
				<p className="pb-3 text-sm text-destructive" role="alert">
					{m.platforms_cannot_run({ error: data.platformError })}
				</p>
			)}
			<div className="max-h-[420px] overflow-auto rounded-lg border bg-background">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>{m.prompt()}</TableHead>
							{data.targetColumns.map((column) => (
								<TableHead key={column.key} className="min-w-24 whitespace-normal">
									{column.label}
								</TableHead>
							))}
							<TableHead>{m.next_run()}</TableHead>
							<TableHead>
								<span className="sr-only">{m.actions()}</span>
							</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{data.prompts.map((prompt) => (
							<TableRow key={prompt.id} className={prompt.enabled ? "" : "opacity-50"}>
								<TableCell className="max-w-64 truncate" title={prompt.value}>
									{prompt.value}
								</TableCell>
								{data.targetColumns.map((column) => (
									<TableCell key={column.key}>
										<TargetCell target={prompt.targets[column.key]} now={dataUpdatedAt} />
									</TableCell>
								))}
								<TableCell className="text-xs text-muted-foreground">{nextRunText(prompt, dataUpdatedAt)}</TableCell>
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
		</>
	);
}

function TargetCell({ target, now }: { target?: AdminTargetStatus; now: number }) {
	if (!target) return <span className="text-muted-foreground">–</span>;
	return (
		<span className={`text-xs ${target.isLate ? "font-medium text-red-600" : "text-muted-foreground"}`}>
			{target.lastRunAt ? formatRelativeShort(target.lastRunAt, now) : m.never()}
			{target.isLate && <span className="sr-only"> {m.brand_status_late()}</span>}
		</span>
	);
}

function nextRunText({ enabled, targets, job }: AdminPromptStatus, now: number): string {
	if (!enabled) return m.disabled();
	if (Object.keys(targets).length === 0) return m.not_scheduled();
	if (!job) return m.nothing_queued();
	if (job.state === "active") return m.running_now();
	const when = job.isDue ? m.waiting_in_queue() : formatRelativeShort(job.startAfter, now);
	return job.failedCycles > 0 ? `${when} · ${m.failed_cycles({ count: job.failedCycles })}` : when;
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
	const isQueued = prompt.job?.isDue ?? false;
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
				disabled={run.isPending || isQueued}
				onClick={() => run.mutate()}
				className="cursor-pointer"
			>
				{run.isPending ? <Spinner /> : <Play />}
				{isQueued ? m.queued() : m.run_now()}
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
