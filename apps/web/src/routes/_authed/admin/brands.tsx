import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { planDisplayName } from "@workspace/config/plans";
import { brandLinkParams } from "@workspace/lib/app-urls";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { ArrowDown, ChevronDown, ChevronRight } from "lucide-react";
import { Fragment, type ReactNode, useRef, useState } from "react";
import { BrandDetail } from "@/components/admin/brand-detail";
import { BrandStatusBadge, LateSummary } from "@/components/admin/brand-status-badge";
import { DelayOverrideDialog } from "@/components/admin/delay-override-dialog";
import { PlanCell } from "@/components/admin/plan-cell";
import { QueryError, RowSkeletons } from "@/components/admin/query-state";
import { WorkerNotice } from "@/components/admin/worker-notice";
import { ListPagination } from "@/components/list-pagination";
import { LookbackSelector, useLookbackPeriod } from "@/components/lookback-selector";
import { SEARCH_DEBOUNCE_MS } from "@/hooks/use-debounced-value";
import { useDeploymentFeatures } from "@/hooks/use-deployment-features";
import {
	ADMIN_BRAND_SORTS,
	ADMIN_PLAN_FILTERS,
	ADMIN_STATUS_GROUPS,
	type AdminBrandSort,
	type AdminPlanFilter,
	type AdminStatusGroup,
	statusGroup,
} from "@/lib/admin/brand-status";
import { formatDelayHours, formatNumber, formatRelative } from "@/lib/admin/format";
import { adminHealthQuery } from "@/lib/admin/health-query";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";
import { listAdminBrandsFn } from "@/server/admin";
import type { AdminBrandRow } from "@/server/admin-core";

interface BrandsSearch {
	lookback?: string;
	q?: string;
	status?: AdminStatusGroup;
	plan?: AdminPlanFilter;
	order?: AdminBrandSort;
	page?: number;
}

const oneOf = <T extends string>(options: readonly T[], value: unknown): T | undefined =>
	options.find((option) => option === value);

export const Route = createFileRoute("/_authed/admin/brands")({
	staticData: { crumb: m.brands },
	head: pageHead({ description: m.admin_brands_subtitle }),
	validateSearch: (search: Record<string, unknown>): BrandsSearch => ({
		lookback: typeof search.lookback === "string" ? search.lookback : undefined,
		// The router parses a numeric search term into a number.
		q: search.q === undefined || search.q === "" ? undefined : String(search.q),
		status: oneOf(ADMIN_STATUS_GROUPS, search.status),
		plan: oneOf(ADMIN_PLAN_FILTERS, search.plan),
		order: oneOf(ADMIN_BRAND_SORTS, search.order),
		page: Number.isInteger(search.page) && Number(search.page) > 0 ? Number(search.page) : undefined,
	}),
	component: AdminBrands,
});

const REFRESH_MS = 60_000;

const GROUP_LABELS: Record<AdminStatusGroup, () => string> = {
	attention: m.needs_attention,
	running: m.on_track,
	inactive: m.not_running,
};

function AdminBrands() {
	const { q, status, plan, order: sort = "status", page = 0 } = Route.useSearch();
	const lookback = useLookbackPeriod();
	const navigate = Route.useNavigate();
	const hasPlans = useDeploymentFeatures()?.billing ?? false;

	const update = (changes: Partial<BrandsSearch>) =>
		navigate({ search: (prev) => ({ ...prev, page: undefined, ...changes }), replace: true, resetScroll: false });

	const { data, error, isPlaceholderData } = useQuery({
		queryKey: ["admin", "brands", { lookback, q, status, plan, sort, page }],
		queryFn: () =>
			listAdminBrandsFn({
				data: { lookback, search: q ?? "", group: status ?? null, plan: plan ?? null, sort, page },
			}),
		placeholderData: keepPreviousData,
		refetchInterval: REFRESH_MS,
	});
	const health = useQuery(adminHealthQuery);

	return (
		<div className="space-y-6">
			<div className="flex flex-wrap items-end justify-between gap-2">
				<div className="space-y-2">
					<h1 className="text-3xl font-bold tracking-tight">{m.brands()}</h1>
					<p className="text-muted-foreground">{m.admin_brands_subtitle()}</p>
				</div>
				<LookbackSelector />
			</div>

			{health.data && <WorkerNotice lastCheckAt={health.data.lastCheckAt} />}

			<div className="flex flex-wrap items-center gap-2">
				<StatusTabs selected={status} counts={data?.groups} onSelect={(group) => update({ status: group })} />
				<SearchBox value={q ?? ""} onSearch={(term) => update({ q: term || undefined })} />
				{hasPlans && <PlanFilter value={plan} onChange={(key) => update({ plan: key })} />}
			</div>

			{error ? (
				<QueryError error={error} />
			) : !data ? (
				<RowSkeletons rows={8} />
			) : data.total === 0 ? (
				<p className="py-12 text-center text-sm text-muted-foreground">{m.no_brands_match()}</p>
			) : (
				<div className={isPlaceholderData ? "opacity-60 transition-opacity" : "transition-opacity"}>
					<BrandsTable rows={data.rows} hasPlans={hasPlans} sort={sort} onSort={(order) => update({ order })} />
					<ListPagination
						page={page}
						pageSize={data.pageSize}
						totalItems={data.total}
						onPageChange={(next) => update({ page: next || undefined })}
					/>
				</div>
			)}
		</div>
	);
}

function BrandsTable({
	rows,
	hasPlans,
	sort,
	onSort,
}: {
	rows: AdminBrandRow[];
	hasPlans: boolean;
	sort: AdminBrandSort;
	onSort: (sort: AdminBrandSort) => void;
}) {
	const queryClient = useQueryClient();
	const [expandedId, setExpandedId] = useState<string | null>(null);
	const sortHead = (key: AdminBrandSort, label: string, right = false) => (
		<SortHead label={label} right={right} selected={sort === key} onSelect={() => onSort(key)} />
	);
	const columnCount = hasPlans ? 9 : 8;

	return (
		<div className="overflow-x-auto rounded-md border">
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead className="w-8" />
						{sortHead("name", m.brand())}
						{sortHead("status", m.status())}
						{hasPlans && <TableHead>{m.plan()}</TableHead>}
						{sortHead("prompts", m.prompts(), true)}
						{sortHead("runs", m.runs(), true)}
						{sortHead("lastRun", m.last_run())}
						<TableHead>{m.cadence()}</TableHead>
						<TableHead className="text-right">{m.actions()}</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{rows.map((brand) => (
						<Fragment key={brand.id}>
							<BrandRow
								brand={brand}
								expanded={expandedId === brand.id}
								onToggle={() => setExpandedId(expandedId === brand.id ? null : brand.id)}
								onUpdate={() => queryClient.invalidateQueries({ queryKey: ["admin"] })}
							/>
							{expandedId === brand.id && (
								<TableRow className="hover:bg-transparent">
									<TableCell colSpan={columnCount} className="bg-muted/30 p-4">
										<div className="w-0 min-w-full overflow-x-auto">
											<BrandDetail brandId={brand.id} />
										</div>
									</TableCell>
								</TableRow>
							)}
						</Fragment>
					))}
				</TableBody>
			</Table>
		</div>
	);
}

function BrandRow({
	brand,
	expanded,
	onToggle,
	onUpdate,
}: {
	brand: AdminBrandRow;
	expanded: boolean;
	onToggle: () => void;
	onUpdate: () => void;
}) {
	const isOwedRuns = statusGroup(brand.status) !== "inactive";
	const Chevron = expanded ? ChevronDown : ChevronRight;
	return (
		<TableRow>
			<TableCell>
				<Button
					variant="ghost"
					size="icon"
					className="size-7 cursor-pointer"
					aria-expanded={expanded}
					aria-label={m.show_prompts_for({ brandName: brand.name })}
					onClick={onToggle}
				>
					<Chevron />
				</Button>
			</TableCell>
			<TableCell>
				<Link
					to="/app/org/$org/brand/$brand"
					params={brandLinkParams({ slug: brand.organizationSlug }, brand)}
					className="font-medium text-primary hover:underline"
				>
					{brand.name}
				</Link>
				<div className="text-xs text-muted-foreground">
					{brand.organizationName === brand.name ? brand.website : `${brand.organizationName} · ${brand.website}`}
				</div>
			</TableCell>
			<TableCell>
				<BrandStatusBadge status={brand.status} />
				<LateSummary brand={brand} />
			</TableCell>
			{brand.plan && (
				<TableCell>
					<PlanCell plan={brand.plan} />
				</TableCell>
			)}
			<TableCell className="text-right tabular-nums">
				{formatNumber(brand.enabledPrompts)}
				<span className="text-muted-foreground">/{formatNumber(brand.totalPrompts)}</span>
				{brand.addedPrompts > 0 && (
					<div className="text-xs text-muted-foreground">
						{m.prompts_added({ formatted: formatNumber(brand.addedPrompts) })}
					</div>
				)}
			</TableCell>
			<TableCell className="text-right tabular-nums">{formatNumber(brand.runs)}</TableCell>
			<TableCell className="text-sm">
				{brand.lastRunAt ? formatRelative(brand.lastRunAt) : <span className="text-muted-foreground">{m.never()}</span>}
			</TableCell>
			<TableCell>
				{isOwedRuns ? formatDelayHours(brand.cadenceHours) : <span className="text-muted-foreground">–</span>}
				{isOwedRuns && brand.delayOverrideHours !== null && (
					<div className="text-xs text-muted-foreground">{m.custom_cadence()}</div>
				)}
			</TableCell>
			<TableCell className="text-right">
				<DelayOverrideDialog brand={brand} onUpdate={onUpdate} />
			</TableCell>
		</TableRow>
	);
}

function SortHead({
	label,
	right,
	selected,
	onSelect,
}: {
	label: string;
	right: boolean;
	selected: boolean;
	onSelect: () => void;
}) {
	return (
		<TableHead className={right ? "text-right" : ""}>
			<button
				type="button"
				aria-pressed={selected}
				onClick={onSelect}
				className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
			>
				{label}
				{selected && <ArrowDown className="size-3" aria-hidden />}
			</button>
		</TableHead>
	);
}

function StatusTabs({
	selected,
	counts,
	onSelect,
}: {
	selected: AdminStatusGroup | undefined;
	counts: Record<AdminStatusGroup, number> | undefined;
	onSelect: (group: AdminStatusGroup | undefined) => void;
}) {
	const all = counts && ADMIN_STATUS_GROUPS.reduce((sum, group) => sum + counts[group], 0);
	const tab = (group: AdminStatusGroup | undefined, label: ReactNode, count: number | undefined) => (
		<button
			key={group ?? "all"}
			type="button"
			aria-pressed={selected === group}
			onClick={() => onSelect(group)}
			className={`cursor-pointer rounded px-3 py-1 text-sm ${
				selected === group ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
			}`}
		>
			{label}
			{count !== undefined && <span className="ml-1.5 text-xs tabular-nums opacity-70">{formatNumber(count)}</span>}
		</button>
	);
	return (
		<div className="flex rounded-md bg-muted p-1">
			{tab(undefined, m.all(), all)}
			{ADMIN_STATUS_GROUPS.map((group) => tab(group, GROUP_LABELS[group](), counts?.[group]))}
		</div>
	);
}

function SearchBox({ value, onSearch }: { value: string; onSearch: (term: string) => void }) {
	const [text, setText] = useState(value);
	const pending = useRef<ReturnType<typeof setTimeout>>(undefined);
	const search = (term: string) => {
		setText(term);
		clearTimeout(pending.current);
		pending.current = setTimeout(() => onSearch(term), SEARCH_DEBOUNCE_MS);
	};
	return (
		<Input
			type="search"
			aria-label={m.search_brands_and_organizations()}
			placeholder={m.search_brands_and_organizations()}
			value={text}
			onChange={(event) => search(event.target.value)}
			className="h-9 w-80"
		/>
	);
}

const ALL_PLANS = "all";

function PlanFilter({
	value,
	onChange,
}: {
	value: AdminPlanFilter | undefined;
	onChange: (plan: AdminPlanFilter | undefined) => void;
}) {
	const labelOf = (plan: string) => {
		const key = oneOf(ADMIN_PLAN_FILTERS, plan);
		if (!key) return m.all_plans();
		return key === "none" ? m.no_plan() : planDisplayName(key);
	};
	return (
		<Select value={value ?? ALL_PLANS} onValueChange={(next) => onChange(oneOf(ADMIN_PLAN_FILTERS, next))}>
			<SelectTrigger aria-label={m.plan()} className="cursor-pointer">
				<SelectValue>{labelOf}</SelectValue>
			</SelectTrigger>
			<SelectContent>
				{[ALL_PLANS, ...ADMIN_PLAN_FILTERS].map((plan) => (
					<SelectItem key={plan} value={plan}>
						{labelOf(plan)}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
