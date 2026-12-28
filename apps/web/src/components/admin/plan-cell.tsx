import { planDisplayName } from "@workspace/config/plans";
import type { AdminPlan } from "@/lib/admin/brand-status";
import { formatDay } from "@/lib/admin/format";
import { m } from "@/paraglide/messages";

function planStateText({ state, date }: AdminPlan): string {
	const day = date && formatDay(date);
	switch (state) {
		case "active":
			return m.plan_state_active();
		case "trialing":
			return m.plan_state_trialing();
		case "canceling":
			return day ? m.plan_state_canceling({ date: day }) : m.plan_state_active();
		case "past_due":
			return day ? m.plan_state_past_due({ date: day }) : m.plan_state_unpaid();
		case "paused":
			return day ? m.plan_state_paused({ date: day }) : m.plan_state_unpaid();
		case "canceled":
			return day ? m.plan_state_canceled({ date: day }) : m.plan_state_ended();
		case "none":
			return m.plan_state_none();
	}
}

const NEEDS_NOTICE = new Set<AdminPlan["state"]>(["canceling", "past_due", "paused"]);

export function PlanCell({ plan }: { plan: AdminPlan }) {
	return (
		<>
			<div>{plan.key ? planDisplayName(plan.key) : m.no_plan()}</div>
			{plan.state !== "active" && (
				<div className={`text-xs ${NEEDS_NOTICE.has(plan.state) ? "text-amber-700" : "text-muted-foreground"}`}>
					{planStateText(plan)}
				</div>
			)}
		</>
	);
}
