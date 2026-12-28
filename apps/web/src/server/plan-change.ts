import type { PlanKey } from "@workspace/config/plans";
import { isOrgAdminRole } from "@workspace/config/roles";
import {
	changeSubscriptionPlan,
	PlanPaymentError,
	SubscriptionNotSwitchableError,
} from "@workspace/deployment/billing";
import { getOrgBillingState } from "@workspace/lib/entitlements";
import { m } from "@/paraglide/messages";

const SWITCHABLE_STATUSES = new Set(["active", "trialing"]);

export async function changeOrganizationPlan(
	org: { id: string; role: string },
	plan: PlanKey,
	reviewedPlan: string,
): Promise<void> {
	if (!isOrgAdminRole(org.role)) {
		throw new Error(m.only_admins_can_change_billing());
	}

	const { subscription } = await getOrgBillingState(org.id);
	// A past-due subscription has to be paid before its plan can change.
	if (!subscription?.stripeSubscriptionId || !SWITCHABLE_STATUSES.has(subscription.status ?? "")) {
		throw new Error(m.only_active_subscription_can_switch());
	}
	if (subscription.plan === plan) return;
	// Whether a switch charges or credits depends on the plan it starts from.
	if (subscription.plan !== reviewedPlan) throw new Error(m.plan_changed_since_page_opened());

	await changeSubscriptionPlan({
		stripeSubscriptionId: subscription.stripeSubscriptionId,
		organizationId: org.id,
		plan,
	}).catch((error: unknown) => {
		console.error("Plan switch failed", error);
		if (error instanceof PlanPaymentError) throw new Error(m.plan_payment_did_not_go_through());
		if (error instanceof SubscriptionNotSwitchableError) throw new Error(m.only_active_subscription_can_switch());
		throw new Error(m.could_not_change_plan(), { cause: error });
	});
}
