import { badgeVariants } from "@workspace/ui/components/badge";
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
	over_prompt_limit: { label: m.brand_status_over_prompt_limit, detail: m.brand_status_over_prompt_limit_detail },
	no_platforms: { label: m.brand_status_no_platforms, detail: m.brand_status_no_platforms_detail },
	brand_disabled: { label: m.brand_status_brand_disabled, detail: m.brand_status_brand_disabled_detail },
	no_prompts: { label: m.brand_status_no_prompts, detail: m.brand_status_no_prompts_detail },
};

const GROUP_STYLE: Record<AdminStatusGroup, { className: string; icon: LucideIcon }> = {
	attention: { className: "border-transparent bg-red-50 text-red-700", icon: AlertTriangle },
	running: { className: "border-transparent bg-emerald-50 text-emerald-700", icon: CheckCircle2 },
	inactive: { className: "border-transparent bg-muted text-muted-foreground", icon: CircleSlash },
};

export function BrandStatusBadge({ brand }: { brand: AdminBrandRow }) {
	const { status, trackedPrompts, latePrompts, enabledPrompts, failingPrompts, lateSince } = brand;
	const { className, icon } = GROUP_STYLE[statusGroup(status)];
	const Icon = status === "awaiting_check" ? Clock : icon;
	return (
		<>
			<Tooltip>
				<TooltipTrigger className={badgeVariants({ variant: "outline", className })}>
					<Icon />
					{status === "late"
						? m.late_of_tracked({
								late: formatNumber(latePrompts),
								total: formatNumber(trackedPrompts ?? enabledPrompts),
							})
						: STATUS_TEXT[status].label()}
				</TooltipTrigger>
				<TooltipContent className="max-w-xs">
					{STATUS_TEXT[status].detail()}
					{lateSince && <div>{m.late_since({ ago: formatRelative(lateSince) })}</div>}
					{failingPrompts > 0 && <div>{m.failing_at_provider({ count: failingPrompts })}</div>}
				</TooltipContent>
			</Tooltip>
			{(status === "on_schedule" || status === "late") &&
				trackedPrompts !== null &&
				trackedPrompts < enabledPrompts && (
					<div className="mt-1 text-xs text-amber-700">
						{m.prompts_tracked_of_enabled({
							tracked: formatNumber(trackedPrompts),
							enabled: formatNumber(enabledPrompts),
						})}
					</div>
				)}
		</>
	);
}
