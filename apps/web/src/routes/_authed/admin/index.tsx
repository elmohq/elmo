import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { buttonVariants } from "@workspace/ui/components/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import type { ReactNode } from "react";
import { BrandStatusBadge, LateSummary } from "@/components/admin/brand-status-badge";
import { QueryError, RowSkeletons } from "@/components/admin/query-state";
import { TrendCharts } from "@/components/admin/trend-charts";
import { WorkerNotice } from "@/components/admin/worker-notice";
import { LookbackSelector, useLookbackPeriod } from "@/components/lookback-selector";
import type { AdminStatusGroup } from "@/lib/admin/brand-status";
import { formatNumber, formatRelative } from "@/lib/admin/format";
import { adminHealthQuery } from "@/lib/admin/health-query";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";
import { getAdminTrendsFn } from "@/server/admin";
import type { AdminProviderHealth, AdminSystemHealth } from "@/server/admin-core";

export const Route = createFileRoute("/_authed/admin/")({
	staticData: { crumb: m.overview },
	head: pageHead({ title: m.admin_dashboard, description: m.admin_dashboard_subtitle }),
	validateSearch: (search: Record<string, unknown>): { lookback?: string } => ({
		lookback: typeof search.lookback === "string" ? search.lookback : undefined,
	}),
	component: AdminOverview,
});

function AdminOverview() {
	const health = useQuery(adminHealthQuery);

	return (
		<div className="space-y-8">
			<div className="space-y-2">
				<h1 className="text-3xl font-bold tracking-tight">{m.admin_dashboard()}</h1>
				<p className="text-muted-foreground">{m.admin_dashboard_subtitle()}</p>
			</div>

			{health.data ? (
				<SystemHealth health={health.data} />
			) : health.error ? (
				<QueryError error={health.error} />
			) : (
				<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
					{[0, 1, 2, 3].map((n) => (
						<Skeleton key={n} className="h-32" />
					))}
				</div>
			)}

			<Trends />
		</div>
	);
}

function Trends() {
	const lookback = useLookbackPeriod();
	const { data, error, isPlaceholderData } = useQuery({
		queryKey: ["admin", "trends", lookback],
		queryFn: () => getAdminTrendsFn({ data: { lookback } }),
		placeholderData: keepPreviousData,
	});
	return (
		<section className="space-y-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h2 className="text-xl font-semibold">{m.trends()}</h2>
				<LookbackSelector />
			</div>
			{error ? (
				<QueryError error={error} />
			) : data ? (
				<div className={isPlaceholderData ? "opacity-60 transition-opacity" : "transition-opacity"}>
					<TrendCharts trends={data} />
				</div>
			) : (
				<Skeleton className="h-72" />
			)}
		</section>
	);
}

function SystemHealth({ health }: { health: AdminSystemHealth }) {
	const total = m.of_total_brands({ count: health.totalBrands, formatted: formatNumber(health.totalBrands) });
	return (
		<>
			<WorkerNotice lastCheckAt={health.lastCheckAt} />
			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
				<GroupCard
					group="attention"
					title={m.needs_attention()}
					value={health.groups.attention}
					alarming={health.groups.attention > 0}
				>
					{m.late_prompts_total({ count: health.latePrompts, formatted: formatNumber(health.latePrompts) })}
				</GroupCard>
				<GroupCard group="running" title={m.on_track()} value={health.groups.running}>
					{total}
				</GroupCard>
				<GroupCard group="inactive" title={m.not_running()} value={health.groups.inactive}>
					{m.not_running_hint()}
				</GroupCard>
				<QueueCard queue={health.queue} lastCheckAt={health.lastCheckAt} />
			</div>
			<div className="grid gap-4 lg:grid-cols-2">
				<AttentionCard brands={health.attention} />
				<ProviderCard providers={health.providers} />
			</div>
		</>
	);
}

function GroupCard({
	group,
	title,
	value,
	alarming = false,
	children,
}: {
	group: AdminStatusGroup;
	title: string;
	value: number;
	alarming?: boolean;
	children: ReactNode;
}) {
	return (
		<Link to="/admin/brands" search={{ status: group }} className="rounded-xl focus-visible:ring-2">
			<Card className="h-full transition-colors hover:bg-muted/40">
				<CardHeader>
					<CardDescription>{title}</CardDescription>
					<CardTitle className={`text-3xl tabular-nums ${alarming ? "text-red-700" : ""}`}>
						{formatNumber(value)}
					</CardTitle>
				</CardHeader>
				<CardContent className="text-xs text-muted-foreground">{children}</CardContent>
			</Card>
		</Link>
	);
}

function QueueCard({ queue, lastCheckAt }: Pick<AdminSystemHealth, "queue" | "lastCheckAt">) {
	return (
		<Card>
			<CardHeader>
				<CardDescription>{m.prompt_queue()}</CardDescription>
				{queue && (
					<CardTitle className="text-3xl tabular-nums">
						{formatNumber(queue.waiting)}{" "}
						<span className="text-sm font-normal text-muted-foreground">{m.queue_waiting()}</span>
					</CardTitle>
				)}
			</CardHeader>
			<CardContent className="space-y-0.5 text-xs text-muted-foreground">
				{queue ? (
					<p>
						{m.queue_running_scheduled({
							running: formatNumber(queue.running),
							scheduled: formatNumber(queue.scheduled),
						})}
					</p>
				) : (
					<p>{m.queue_not_created()}</p>
				)}
				{queue?.oldestWaitingAt && <p>{m.queue_oldest_waiting({ ago: formatRelative(queue.oldestWaitingAt) })}</p>}
				{lastCheckAt && <p>{m.schedules_checked({ ago: formatRelative(lastCheckAt) })}</p>}
			</CardContent>
		</Card>
	);
}

function AttentionCard({ brands }: { brands: AdminSystemHealth["attention"] }) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>{m.needs_attention()}</CardTitle>
				{brands.length > 0 && (
					<CardAction>
						<Link
							to="/admin/brands"
							search={{ status: "attention" }}
							className={buttonVariants({ variant: "outline", size: "sm" })}
						>
							{m.view_all()}
						</Link>
					</CardAction>
				)}
			</CardHeader>
			<CardContent>
				{brands.length === 0 ? (
					<p className="text-sm text-muted-foreground">{m.no_brands_need_attention()}</p>
				) : (
					<ul className="divide-y">
						{brands.map((brand) => (
							<li key={brand.id} className="flex items-start justify-between gap-4 py-2 first:pt-0 last:pb-0">
								<div className="min-w-0">
									<Link
										to="/admin/brands"
										search={{ q: brand.name, status: "attention" }}
										className="font-medium hover:underline"
									>
										{brand.name}
									</Link>
									<LateSummary brand={brand} />
								</div>
								<BrandStatusBadge status={brand.status} />
							</li>
						))}
					</ul>
				)}
			</CardContent>
		</Card>
	);
}

/** Above this share of failed calls a provider is likely what's making prompts late. */
const FAILURE_ALARM = 0.1;

function ProviderCard({ providers }: { providers: AdminProviderHealth[] }) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>{m.provider_health()}</CardTitle>
				<CardDescription>{m.provider_health_description()}</CardDescription>
			</CardHeader>
			<CardContent>
				{providers.length === 0 ? (
					<p className="text-sm text-muted-foreground">{m.no_provider_calls()}</p>
				) : (
					<div className="max-h-72 overflow-auto">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>{m.platform()}</TableHead>
									<TableHead className="text-right">{m.calls()}</TableHead>
									<TableHead className="text-right">{m.failed_calls()}</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{providers.map((row) => (
									<ProviderRow key={`${row.provider}|${row.model}|${row.webSearch}`} row={row} />
								))}
							</TableBody>
						</Table>
					</div>
				)}
			</CardContent>
		</Card>
	);
}

function ProviderRow({ row }: { row: AdminProviderHealth }) {
	const rate = row.failures / row.attempts;
	return (
		<TableRow>
			<TableCell>
				{row.webSearch ? `${row.label} (web)` : row.label}{" "}
				<span className="text-xs text-muted-foreground">{row.provider}</span>
			</TableCell>
			<TableCell className="text-right tabular-nums">{formatNumber(row.attempts)}</TableCell>
			<TableCell className={`text-right tabular-nums ${rate >= FAILURE_ALARM ? "font-medium text-red-700" : ""}`}>
				{formatNumber(row.failures)} ({Math.round(rate * 100)}%)
			</TableCell>
		</TableRow>
	);
}
