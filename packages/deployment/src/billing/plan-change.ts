/**
 * Switching an org's plan in place. Stripe's portal refuses to update a
 * subscription with more than one item, and the premium add-on is a second
 * item, so plan changes edit the subscription through the API instead.
 *
 * The plugin's customer.subscription.updated webhook records the new plan and
 * the add-on sync in plugin.ts records the new add-on quantity; both are also
 * written here so the change shows up before the webhook lands.
 */

import { PLANS, type PlanKey, stripePlanLookupKey } from "@workspace/config/plans";
import { db } from "@workspace/lib/db/db";
import { subscription as subscriptionTable } from "@workspace/lib/db/schema";
import { eq } from "drizzle-orm";
import Stripe from "stripe";
import {
	baseItemInterval,
	extractPremiumAddonQuantity,
	isPremiumAddonItem,
	type SubscriptionItemLike,
	savePremiumAddonQuantity,
} from "./addon";
import { getStripeClient } from "./stripe-client";

/**
 * Item edits that move a subscription onto `plan`: the base item takes the new
 * price, and add-on items are dropped when the plan doesn't sell the add-on —
 * otherwise Stripe would keep billing for pairings the plan no longer grants.
 */
function planChangeItems(
	items: SubscriptionItemLike[],
	plan: PlanKey,
	priceId: string,
): Stripe.SubscriptionUpdateParams.Item[] {
	const base = items.find((item) => !isPremiumAddonItem(item));
	if (!base) throw new Error("Subscription has no plan item to switch");

	const edits: Stripe.SubscriptionUpdateParams.Item[] = [{ id: base.id, price: priceId }];
	if (!PLANS[plan].premiumAddonAvailable) {
		for (const item of items.filter(isPremiumAddonItem)) edits.push({ id: item.id, deleted: true });
	}
	return edits;
}

/**
 * A dearer plan is invoiced and paid at once, and the switch fails outright if
 * the payment does: left to the next invoice, an annual customer would hold the
 * new plan for up to a year before paying for it. A cheaper plan's credit waits
 * for the next invoice, since there is nothing to collect.
 */
function planChangeBilling(
	items: SubscriptionItemLike[],
	newUnitAmount: number | null,
): Pick<Stripe.SubscriptionUpdateParams, "proration_behavior" | "payment_behavior"> {
	const base = items.find((item) => !isPremiumAddonItem(item));
	const upgrade = (newUnitAmount ?? 0) > (base?.price.unit_amount ?? 0);
	return upgrade
		? { proration_behavior: "always_invoice", payment_behavior: "error_if_incomplete" }
		: { proration_behavior: "create_prorations" };
}

const PLUGIN_SCHEDULE_SOURCE = "@better-auth/stripe";

/**
 * A plan change the plugin scheduled for the period end would later overwrite
 * this one, so it is released first. Schedules made elsewhere are left alone.
 */
async function releasePluginSchedule(stripe: Stripe, subscription: Stripe.Subscription): Promise<boolean> {
	const scheduleId = typeof subscription.schedule === "string" ? subscription.schedule : subscription.schedule?.id;
	if (!scheduleId) return false;
	const schedule = await stripe.subscriptionSchedules.retrieve(scheduleId);
	if (schedule.status !== "active" || schedule.metadata?.source !== PLUGIN_SCHEDULE_SOURCE) return false;
	await stripe.subscriptionSchedules.release(scheduleId);
	return true;
}

/** The upgrade was not paid, so Stripe left the subscription on its old plan. */
export class PlanPaymentError extends Error {}

/** Stripe credits a downgrade as if open invoices will be paid, so an unpaid subscription can't switch. */
export class SubscriptionNotSwitchableError extends Error {}

export async function changeSubscriptionPlan(input: {
	stripeSubscriptionId: string;
	organizationId: string;
	plan: PlanKey;
}): Promise<void> {
	const stripe = getStripeClient();
	const current = await stripe.subscriptions.retrieve(input.stripeSubscriptionId);
	if (current.status !== "active" && current.status !== "trialing") {
		throw new SubscriptionNotSwitchableError(`Subscription is ${current.status}`);
	}
	const items = current.items.data;

	const lookupKey = stripePlanLookupKey(input.plan, baseItemInterval(items));
	const prices = await stripe.prices.list({ lookup_keys: [lookupKey], limit: 1 });
	const price = prices.data[0];
	if (!price) {
		throw new Error(
			`Stripe price with lookup key "${lookupKey}" not found — run packages/deployment/scripts/bootstrap-stripe.ts against this Stripe account`,
		);
	}

	const edits = planChangeItems(items, input.plan, price.id);
	const scheduleReleased = await releasePluginSchedule(stripe, current);

	const updated = await stripe.subscriptions
		.update(current.id, { items: edits, ...planChangeBilling(items, price.unit_amount) })
		.catch((error: unknown) => {
			if (error instanceof Stripe.errors.StripeCardError) {
				throw new PlanPaymentError("The payment for the new plan was declined", { cause: error });
			}
			throw error;
		});

	await db
		.update(subscriptionTable)
		.set({ plan: input.plan, ...(scheduleReleased && { stripeScheduleId: null }) })
		.where(eq(subscriptionTable.stripeSubscriptionId, current.id));
	await savePremiumAddonQuantity(input.organizationId, extractPremiumAddonQuantity(updated.items.data));
}
