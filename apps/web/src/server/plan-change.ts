import type { PlanKey } from "@workspace/config/plans";
import { isOrgAdminRole } from "@workspace/config/roles";
import { changeSubscriptionPlan, PlanPaymentError } from "@workspace/deployment/billing";
import { getOrgBillingState } from "@workspace/lib/entitlements";
import { m } from "@/paraglide/messages";

const SWITCHABLE_STATUSES = new Set(["active", "trialing"]);

export async function changeOrganizationPlan(org: { id: string; role: string }, plan: PlanKey): Promise<void> {
	if (!isOrgAdminRole(org.role)) {
		throw new Error(m.only_admins_can_change_billing());
	}

	const { subscription } = await getOrgBillingState(org.id);
	// A past-due subscription has to be paid before its plan can change.
	if (!subscription?.stripeSubscriptionId || !SWITCHABLE_STATUSES.has(subscription.status ?? "")) {
		throw new Error(m.only_active_subscription_can_switch());
	}
	if (subscription.plan === plan) return;

	await changeSubscriptionPlan({
		stripeSubscriptionId: subscription.stripeSubscriptionId,
		organizationId: org.id,
		plan,
	}).catch((error: unknown) => {
		if (error instanceof PlanPaymentError) throw new Error(m.plan_payment_did_not_go_through());
		throw error;
	});
}
