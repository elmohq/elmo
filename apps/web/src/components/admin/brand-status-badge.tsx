import { Badge } from "@workspace/ui/components/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { AlertTriangle, CheckCircle2, CircleSlash, Clock, type LucideIcon } from "lucide-react";
import { type AdminBrandStatus, type AdminStatusGroup, statusGroup } from "@/lib/admin/brand-status";
import { formatNumber, formatRelative } from "@/lib/admin/format";
import { m } from "@/paraglide/messages";
import type { AdminBrandRow } from "@/server/admin-core";

const STATUS_TEXT: Record<AdminBrandStatus, { label: () => string; detail: () => string }> = {
	late: { label: m.brand_status_late, detail: m.brand_status_late_detail },
	unscheduled: { label: m.brand_status_unscheduled, detail: m.brand_status_unscheduled_detail },
	awaiting_check: { label: m.brand_status_awaiting_check, detail: m.brand_status_awaiting_check_detail },
	on_schedule: { label: m.brand_status_on_schedule, detail: m.brand_status_on_schedule_detail },
	payment_paused: { label: m.brand_status_payment_paused, detail: m.brand_status_payment_paused_detail },
	churned: { label: m.brand_status_churned, detail: m.brand_status_churned_detail },
	no_plan: { label: m.brand_status_no_plan, detail: m.brand_status_no_plan_detail },
	brand_disabled: { label: m.brand_status_brand_disabled, detail: m.brand_status_brand_disabled_detail },
	no_prompts: { label: m.brand_status_no_prompts, detail: m.brand_status_no_prompts_detail },
};

const GROUP_STYLE: Record<AdminStatusGroup, { className: string; icon: LucideIcon }> = {
	attention: { className: "border-transparent bg-red-100 text-red-800", icon: AlertTriangle },
	running: { className: "border-transparent bg-emerald-100 text-emerald-800", icon: CheckCircle2 },
	inactive: { className: "text-muted-foreground", icon: CircleSlash },
};

export function BrandStatusBadge({ status }: { status: AdminBrandStatus }) {
	const { className, icon } = GROUP_STYLE[statusGroup(status)];
	const Icon = status === "awaiting_check" ? Clock : icon;
	return (
		<Tooltip>
			<TooltipTrigger render={<Badge variant="outline" className={className} />}>
				<Icon />
				{STATUS_TEXT[status].label()}
			</TooltipTrigger>
			<TooltipContent className="max-w-xs">{STATUS_TEXT[status].detail()}</TooltipContent>
		</Tooltip>
	);
}

export function LateSummary({ brand }: { brand: AdminBrandRow }) {
	if (brand.status !== "late") return null;
	return (
		<div className="text-xs text-muted-foreground">
			{m.late_of_tracked({ late: formatNumber(brand.latePrompts), total: brand.enabledPrompts })}
			{brand.lateSince && ` · ${m.late_since({ ago: formatRelative(brand.lateSince) })}`}
			{brand.failingPrompts > 0 && <div>{m.failing_at_provider({ count: brand.failingPrompts })}</div>}
		</div>
	);
}
