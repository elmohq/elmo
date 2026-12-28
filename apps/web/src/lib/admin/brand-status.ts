import type { Entitlements } from "@workspace/config/entitlements";
import { isPlanKey, PLAN_KEYS, type PlanKey } from "@workspace/config/plans";

export const ADMIN_BRAND_STATUSES = [
	"late",
	"unscheduled",
	"awaiting_check",
	"on_schedule",
	"payment_paused",
	"churned",
	"no_plan",
	"over_prompt_limit",
	"no_platforms",
	"brand_disabled",
	"no_prompts",
] as const;
export type AdminBrandStatus = (typeof ADMIN_BRAND_STATUSES)[number];

export const ADMIN_STATUS_GROUPS = ["attention", "running", "inactive"] as const;
export type AdminStatusGroup = (typeof ADMIN_STATUS_GROUPS)[number];

const GROUP_BY_STATUS: Record<AdminBrandStatus, AdminStatusGroup> = {
	late: "attention",
	unscheduled: "attention",
	awaiting_check: "running",
	on_schedule: "running",
	payment_paused: "inactive",
	churned: "inactive",
	no_plan: "inactive",
	over_prompt_limit: "inactive",
	no_platforms: "inactive",
	brand_disabled: "inactive",
	no_prompts: "inactive",
};

export function statusGroup(status: AdminBrandStatus): AdminStatusGroup {
	return GROUP_BY_STATUS[status];
}

interface SubscriptionFacts {
	plan: string;
	status: string;
	periodEnd: Date | null;
	endedAt: Date | null;
	canceledAt: Date | null;
	cancelAtPeriodEnd: boolean | null;
	cancelAt: Date | null;
}

const PAYMENT_FAILED = new Set(["unpaid", "paused"]);

interface BrandFacts {
	brandEnabled: boolean;
	enabledPrompts: number;
	enabledModels: string[] | null;
	firstPoolPosition: number | null;
	entitlements: Pick<Entitlements, "standing" | "maxPrompts">;
	subscriptionStatus: string | null;
	health: { trackedPrompts: number; latePrompts: number } | null;
}

export function resolveBrandStatus(input: BrandFacts): AdminBrandStatus {
	const { standing } = input.entitlements;
	if (standing === "paused") return "payment_paused";
	if (standing === "none") {
		if (input.subscriptionStatus === "canceled") return "churned";
		return PAYMENT_FAILED.has(input.subscriptionStatus ?? "") ? "payment_paused" : "no_plan";
	}
	if (!input.brandEnabled) return "brand_disabled";
	if (input.enabledPrompts === 0) return "no_prompts";
	if (!input.health) return "awaiting_check";
	if (input.health.latePrompts > 0) return "late";
	if (input.health.trackedPrompts > 0) return "on_schedule";
	return whyNothingRuns(input);
}

function whyNothingRuns({ enabledModels, firstPoolPosition, entitlements: { maxPrompts } }: BrandFacts) {
	if (enabledModels?.length === 0) return "no_platforms";
	const isPastLimit = maxPrompts !== null && firstPoolPosition !== null && firstPoolPosition > maxPrompts;
	return isPastLimit ? "over_prompt_limit" : "unscheduled";
}

type AdminPlanState = "active" | "trialing" | "canceling" | "past_due" | "paused" | "canceled" | "none";

export interface AdminPlan {
	key: PlanKey | "custom" | null;
	state: AdminPlanState;
	date: string | null;
}

function planState(entitlements: Pick<Entitlements, "standing" | "planKey">, sub: SubscriptionFacts | null) {
	if (entitlements.planKey === "custom") return { state: "active", date: null } as const;
	if (!sub) return { state: "none", date: null } as const;
	if (entitlements.standing === "paused" || PAYMENT_FAILED.has(sub.status)) {
		return { state: "paused", date: null } as const;
	}
	if (entitlements.standing === "grace") return { state: "past_due", date: null } as const;
	if (entitlements.standing === "none") {
		return sub.status === "canceled"
			? ({ state: "canceled", date: sub.endedAt ?? sub.canceledAt } as const)
			: ({ state: "none", date: null } as const);
	}
	if (sub.cancelAtPeriodEnd || sub.cancelAt) {
		return { state: "canceling", date: sub.cancelAt ?? sub.periodEnd } as const;
	}
	return { state: sub.status === "trialing" ? "trialing" : "active", date: null } as const;
}

export function describePlan(
	entitlements: Pick<Entitlements, "standing" | "planKey">,
	subscription: SubscriptionFacts | null,
): AdminPlan {
	const { state, date } = planState(entitlements, subscription);
	const formerKey = state !== "none" && subscription && isPlanKey(subscription.plan) ? subscription.plan : null;
	return { key: entitlements.planKey ?? formerKey, state, date: date?.toISOString() ?? null };
}

export const ADMIN_SEARCH_MAX_LENGTH = 200;
export const ADMIN_BRAND_SORTS = ["status", "name", "prompts", "runs", "lastRun"] as const;
export type AdminBrandSort = (typeof ADMIN_BRAND_SORTS)[number];
export const ADMIN_PLAN_FILTERS = [...PLAN_KEYS, "custom", "none"] as const;
export type AdminPlanFilter = (typeof ADMIN_PLAN_FILTERS)[number];
