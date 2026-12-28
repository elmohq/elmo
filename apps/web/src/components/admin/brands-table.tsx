import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { brandLinkParams } from "@workspace/lib/app-urls";
import { Button } from "@workspace/ui/components/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { ArrowDown, ChevronRight } from "lucide-react";
import { Fragment } from "react";
import { BrandDetail } from "@/components/admin/brand-detail";
import { BrandStatusBadge } from "@/components/admin/brand-status-badge";
import { DelayOverrideDialog } from "@/components/admin/delay-override-dialog";
import { PlanCell } from "@/components/admin/plan-cell";
import { RunSparkline } from "@/components/admin/run-sparkline";
import { SiteIcon } from "@/components/site-icon";
import { usePeriodicRender } from "@/hooks/use-periodic-render";
import { type AdminBrandSort, statusGroup } from "@/lib/admin/brand-status";
import { formatDelayHours, formatNumber, formatRelative } from "@/lib/admin/format";
import { m } from "@/paraglide/messages";
import type { AdminBrandListRow } from "@/server/admin-core";

export function BrandsTable({
	rows,
	hasPlans,
	sort,
	onSort,
	expandedId,
	onExpand,
	editingId,
	onEdit,
}: {
	rows: AdminBrandListRow[];
	hasPlans: boolean;
	sort: AdminBrandSort;
	onSort: (sort: AdminBrandSort) => void;
	expandedId: string | null;
	onExpand: (brandId: string | null) => void;
	editingId: string | null;
	onEdit: (brandId: string | null) => void;
}) {
	const queryClient = useQueryClient();
	usePeriodicRender();
	const sortHead = (key: AdminBrandSort, label: string, right = false) => (
		<SortHead
			label={label}
			right={right}
			direction={key === "name" ? "ascending" : "descending"}
			selected={sort === key}
			onSelect={() => onSort(key)}
		/>
	);
	const columnCount = hasPlans ? 8 : 7;

	return (
		<Table>
			<TableHeader>
				<TableRow className="hover:bg-transparent">
					{sortHead("name", m.brand())}
					{sortHead("status", m.status())}
					{hasPlans && <TableHead>{m.plan()}</TableHead>}
					{sortHead("prompts", m.prompts(), true)}
					{sortHead("runs", m.runs(), true)}
					{sortHead("lastRun", m.last_run())}
					<TableHead>{m.cadence()}</TableHead>
					<TableHead>
						<span className="sr-only">{m.actions()}</span>
					</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{rows.map((brand) => (
					<Fragment key={brand.id}>
						<BrandRow
							brand={brand}
							expanded={expandedId === brand.id}
							onToggle={() => onExpand(expandedId === brand.id ? null : brand.id)}
							editing={editingId === brand.id}
							onEdit={(open) => onEdit(open ? brand.id : null)}
							onUpdate={() => queryClient.invalidateQueries({ queryKey: ["admin"] })}
						/>
						{expandedId === brand.id && (
							<TableRow className="hover:bg-transparent">
								<TableCell colSpan={columnCount} className="bg-muted/40 p-0">
									<div className="w-0 min-w-full p-3">
										<BrandDetail brandId={brand.id} />
									</div>
								</TableCell>
							</TableRow>
						)}
					</Fragment>
				))}
			</TableBody>
		</Table>
	);
}

function BrandRow({
	brand,
	expanded,
	onToggle,
	editing,
	onEdit,
	onUpdate,
}: {
	brand: AdminBrandListRow;
	expanded: boolean;
	onToggle: () => void;
	editing: boolean;
	onEdit: (open: boolean) => void;
	onUpdate: () => void;
}) {
	const isOwedRuns = statusGroup(brand.status) !== "inactive";
	return (
		<TableRow className={isOwedRuns ? "" : "text-muted-foreground"}>
			<TableCell>
				<div className="flex items-center gap-3">
					<Button
						variant="ghost"
						size="icon"
						className="size-6 cursor-pointer text-muted-foreground"
						aria-expanded={expanded}
						aria-label={m.show_prompts_for({ brandName: brand.name })}
						onClick={onToggle}
					>
						<ChevronRight className={`transition-transform ${expanded ? "rotate-90" : ""}`} />
					</Button>
					<SiteIcon domain={brand.website} size="md" />
					<div className="min-w-0">
						<Link
							to="/app/org/$org/brand/$brand"
							params={brandLinkParams({ slug: brand.organizationSlug }, brand)}
							className="font-medium text-foreground hover:underline"
						>
							{brand.name}
						</Link>
						<div className="max-w-52 truncate text-xs text-muted-foreground" title={brand.organizationName}>
							{brand.website.replace(/^https?:\/\/(www\.)?/, "")}
						</div>
					</div>
				</div>
			</TableCell>
			<TableCell>
				<BrandStatusBadge brand={brand} />
			</TableCell>
			{brand.plan && (
				<TableCell>
					<PlanCell plan={brand.plan} />
				</TableCell>
			)}
			<TableCell className="text-right tabular-nums">
				{formatNumber(brand.enabledPrompts)}
				{brand.addedPrompts > 0 && <div className="text-xs text-emerald-600">+{formatNumber(brand.addedPrompts)}</div>}
			</TableCell>
			<TableCell>
				<div className="flex items-center justify-end gap-3 tabular-nums">
					<RunSparkline runs={brand.runTrend} />
					<span className="min-w-12 text-right">{formatNumber(brand.runs)}</span>
				</div>
			</TableCell>
			<TableCell>{brand.lastRunAt ? formatRelative(brand.lastRunAt) : m.never()}</TableCell>
			<TableCell>
				{isOwedRuns ? formatDelayHours(brand.cadenceHours) : "–"}
				{isOwedRuns && brand.delayOverrideHours !== null && (
					<div className="text-xs text-muted-foreground">{m.custom_cadence()}</div>
				)}
			</TableCell>
			<TableCell className="text-right">
				<DelayOverrideDialog brand={brand} open={editing} onOpenChange={onEdit} onUpdate={onUpdate} />
			</TableCell>
		</TableRow>
	);
}

function SortHead({
	label,
	right,
	direction,
	selected,
	onSelect,
}: {
	label: string;
	right: boolean;
	direction: "ascending" | "descending";
	selected: boolean;
	onSelect: () => void;
}) {
	return (
		<TableHead className={right ? "text-right" : ""} aria-sort={selected ? direction : undefined}>
			<button
				type="button"
				onClick={onSelect}
				className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
			>
				{label}
				{selected && <ArrowDown className="size-3" aria-hidden />}
			</button>
		</TableHead>
	);
}
