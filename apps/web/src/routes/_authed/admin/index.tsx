import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Card } from "@workspace/ui/components/card";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { useState } from "react";
import { PlanFilter, SearchBox, StatusTabs } from "@/components/admin/brand-filters";
import { BrandsTable } from "@/components/admin/brands-table";
import { QueryError, RowSkeletons } from "@/components/admin/query-state";
import { RunHealth } from "@/components/admin/run-health";
import { TrendCharts } from "@/components/admin/trend-charts";
import { WorkerNotice } from "@/components/admin/worker-notice";
import { ListPagination } from "@/components/list-pagination";
import { LookbackSelector, useLookbackPeriod } from "@/components/lookback-selector";
import { useDeploymentFeatures } from "@/hooks/use-deployment-features";
import {
	ADMIN_BRAND_SORTS,
	ADMIN_PLAN_FILTERS,
	ADMIN_STATUS_GROUPS,
	type AdminBrandSort,
	type AdminPlanFilter,
	type AdminStatusGroup,
} from "@/lib/admin/brand-status";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";
import { getAdminSystemHealthFn, getAdminTrendsFn, listAdminBrandsFn } from "@/server/admin";
import type { AdminBrandPage } from "@/server/admin-core";

interface AdminSearch {
	lookback?: string;
	q?: string;
	status?: AdminStatusGroup;
	plan?: AdminPlanFilter;
	order?: AdminBrandSort;
	page?: number;
}

const oneOf = <T extends string>(options: readonly T[], value: unknown): T | undefined =>
	options.find((option) => option === value);

export const Route = createFileRoute("/_authed/admin/")({
	staticData: { crumb: m.brands },
	head: pageHead({ title: m.admin_dashboard, description: m.admin_dashboard_subtitle }),
	validateSearch: (search: Record<string, unknown>): AdminSearch => ({
		lookback: typeof search.lookback === "string" ? search.lookback : undefined,
		// The router parses a numeric search term into a number.
		q: search.q === undefined || search.q === "" ? undefined : String(search.q),
		status: oneOf(ADMIN_STATUS_GROUPS, search.status),
		plan: oneOf(ADMIN_PLAN_FILTERS, search.plan),
		order: oneOf(ADMIN_BRAND_SORTS, search.order),
		page: Number.isInteger(search.page) && Number(search.page) > 0 ? Number(search.page) : undefined,
	}),
	component: AdminDashboard,
});

function AdminDashboard() {
	const health = useQuery({
		queryKey: ["admin", "health"],
		queryFn: () => getAdminSystemHealthFn(),
		refetchInterval: 30_000,
	});
	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-end justify-between gap-4">
				<div className="space-y-2">
					<h1 className="text-3xl font-bold tracking-tight">{m.admin_dashboard()}</h1>
					<p className="text-muted-foreground">{m.admin_dashboard_subtitle()}</p>
				</div>
				<LookbackSelector />
			</div>

			{health.data && <WorkerNotice lastCheckAt={health.data.lastCheckAt} now={health.dataUpdatedAt} />}
			<Trends />
			{health.error && <QueryError error={health.error} />}
			{health.data ? (
				<RunHealth health={health.data} now={health.dataUpdatedAt} />
			) : (
				!health.error && <Skeleton className="h-36 rounded-xl" />
			)}
			<Brands />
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
	if (!data) {
		if (error) return <QueryError error={error} />;
		return (
			<div className="grid gap-4 lg:grid-cols-2">
				{[0, 1, 2, 3].map((n) => (
					<Skeleton key={n} className="h-64 rounded-xl" />
				))}
			</div>
		);
	}
	return (
		<div className={isPlaceholderData ? "opacity-60 transition-opacity" : "transition-opacity"}>
			{error && <QueryError error={error} />}
			<TrendCharts trends={data} />
		</div>
	);
}

function Brands() {
	const { q, status, plan, order: sort = "status", page = 0 } = Route.useSearch();
	const lookback = useLookbackPeriod();
	const navigate = Route.useNavigate();
	const hasPlans = useDeploymentFeatures()?.billing ?? false;
	const [expandedId, setExpandedId] = useState<string | null>(null);
	const [editingId, setEditingId] = useState<string | null>(null);
	const isInUse = (list: AdminBrandPage | undefined) =>
		list?.rows.some(({ id }) => id === expandedId || id === editingId) ?? false;

	const update = (changes: Partial<AdminSearch>) =>
		navigate({ search: (prev) => ({ ...prev, page: undefined, ...changes }), replace: true, resetScroll: false });

	const { data, error, isPlaceholderData, dataUpdatedAt } = useQuery({
		queryKey: ["admin", "brands", { lookback, q, status, plan, sort, page }],
		queryFn: () =>
			listAdminBrandsFn({
				data: { lookback, search: q ?? "", group: status ?? null, plan: plan ?? null, sort, page },
			}),
		placeholderData: keepPreviousData,
		// A refresh can move a row to another page, closing what is open on it.
		refetchInterval: ({ state }) => (isInUse(state.data) ? false : 60_000),
		refetchOnWindowFocus: ({ state }) => !isInUse(state.data),
	});

	return (
		<Card className="gap-4 py-5">
			<div className="flex flex-wrap items-center gap-2 px-6">
				<h2 className="mr-auto font-semibold">{m.brands()}</h2>
				<StatusTabs selected={status} counts={data?.groups} onSelect={(group) => update({ status: group })} />
				<SearchBox value={q ?? ""} onSearch={(term) => update({ q: term || undefined })} />
				{hasPlans && <PlanFilter value={plan} onChange={(key) => update({ plan: key })} />}
			</div>
			<div className={`px-4 transition-opacity ${isPlaceholderData ? "opacity-60" : ""}`}>
				{error && <QueryError error={error} />}
				{!data ? (
					!error && <RowSkeletons rows={8} />
				) : data.total === 0 ? (
					<p className="py-12 text-center text-sm text-muted-foreground">{m.no_brands_match()}</p>
				) : (
					<>
						<BrandsTable
							rows={data.rows}
							now={isPlaceholderData ? Date.now() : dataUpdatedAt}
							hasPlans={hasPlans}
							sort={sort}
							onSort={(order) => update({ order })}
							expandedId={expandedId}
							onExpand={setExpandedId}
							editingId={editingId}
							onEdit={setEditingId}
						/>
						<ListPagination
							page={data.page}
							pageSize={data.pageSize}
							totalItems={data.total}
							onPageChange={(next) => update({ page: next || undefined })}
						/>
					</>
				)}
			</div>
		</Card>
	);
}
