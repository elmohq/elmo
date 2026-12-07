import type { PlanKey } from "@workspace/config/plans";
import { isOrgAdminRole } from "@workspace/config/roles";
import { changeSubscriptionPlan } from "@workspace/deployment/billing";
import { getOrgBillingState } from "@workspace/lib/entitlements";

const SWITCHABLE_STATUSES = new Set(["active", "trialing"]);

export async function changeOrganizationPlan(org: { id: string; role: string }, plan: PlanKey): Promise<void> {
	if (!isOrgAdminRole(org.role)) {
		throw new Error("Only organization admins can change billing");
	}

	const { subscription } = await getOrgBillingState(org.id);
	// A past-due subscription has to be paid before its plan can change.
	if (!subscription?.stripeSubscriptionId || !SWITCHABLE_STATUSES.has(subscription.status ?? "")) {
		throw new Error("Only an active subscription can switch plans");
	}
	if (subscription.plan === plan) return;

	await changeSubscriptionPlan({
		stripeSubscriptionId: subscription.stripeSubscriptionId,
		organizationId: org.id,
		plan,
	});
}
