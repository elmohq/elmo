import { PREMIUM_ADDON_LOOKUP_KEYS, stripePlanLookupKey } from "@workspace/config/plans";
import Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";

const PRICES: Record<string, number> = {
	[stripePlanLookupKey("basic", "monthly")]: 9900,
	[stripePlanLookupKey("pro", "monthly")]: 29900,
	[stripePlanLookupKey("business", "monthly")]: 64900,
	[stripePlanLookupKey("pro", "annual")]: 299000,
	[stripePlanLookupKey("business", "annual")]: 649000,
};

const fake = vi.hoisted(() => ({
	subscription: {} as Record<string, unknown>,
	schedule: {} as Record<string, unknown>,
	updateError: null as Error | null,
	update: vi.fn(),
	release: vi.fn(),
	planWrites: [] as Record<string, unknown>[],
	addonWrites: [] as number[],
}));

vi.mock("./stripe-client", () => ({
	getStripeClient: () => ({
		subscriptions: { retrieve: async () => fake.subscription, update: fake.update },
		prices: {
			list: async ({ lookup_keys }: { lookup_keys: string[] }) => ({
				data: lookup_keys
					.filter((key) => key in PRICES)
					.map((key) => ({ id: `price_${key}`, unit_amount: PRICES[key] })),
			}),
		},
		subscriptionSchedules: { retrieve: async () => fake.schedule, release: fake.release },
	}),
}));

vi.mock("@workspace/lib/db/db", () => ({
	db: {
		update: () => ({
			set: (values: Record<string, unknown>) => {
				fake.planWrites.push(values);
				return { where: async () => {} };
			},
		}),
		insert: () => ({
			values: (values: { premiumAddonQuantity: number }) => {
				fake.addonWrites.push(values.premiumAddonQuantity);
				return { onConflictDoUpdate: async () => {} };
			},
		}),
	},
}));

const { changeSubscriptionPlan, PlanPaymentError, SubscriptionNotSwitchableError } = await import("./plan-change");

function item(id: string, lookupKey: string, quantity = 1) {
	const interval = lookupKey.endsWith("annual") ? "year" : "month";
	return {
		id,
		quantity,
		price: { id: `price_${lookupKey}`, lookup_key: lookupKey, unit_amount: PRICES[lookupKey], recurring: { interval } },
	};
}

const proPlan = item("si_plan", stripePlanLookupKey("pro", "monthly"));
const addon = item("si_addon", PREMIUM_ADDON_LOOKUP_KEYS.monthly, 5);

function switchTo(plan: "basic" | "pro" | "business") {
	return changeSubscriptionPlan({ stripeSubscriptionId: "sub_1", organizationId: "org_1", plan });
}

describe("changeSubscriptionPlan", () => {
	beforeEach(() => {
		fake.subscription = { id: "sub_1", status: "active", schedule: null, items: { data: [proPlan, addon] } };
		fake.schedule = {};
		fake.updateError = null;
		fake.planWrites = [];
		fake.addonWrites = [];
		fake.release.mockReset();
		fake.update.mockReset();
		fake.update.mockImplementation(
			async (_id: string, params: { items: { id: string; price?: string; deleted?: boolean }[] }) => {
				if (fake.updateError) throw fake.updateError;
				const deleted = new Set(params.items.filter((edit) => edit.deleted).map((edit) => edit.id));
				const current = (fake.subscription.items as { data: { id: string }[] }).data;
				return { items: { data: current.filter((existing) => !deleted.has(existing.id)) } };
			},
		);
	});

	it("charges an upgrade right away and keeps the add-on the new plan still sells", async () => {
		await switchTo("business");

		expect(fake.update).toHaveBeenCalledWith("sub_1", {
			items: [{ id: "si_plan", price: `price_${stripePlanLookupKey("business", "monthly")}` }],
			proration_behavior: "always_invoice",
			payment_behavior: "error_if_incomplete",
		});
		expect(fake.planWrites).toEqual([{ plan: "business" }]);
		expect(fake.addonWrites).toEqual([5]);
	});

	it("credits a downgrade to the next invoice and drops the add-on the new plan doesn't sell", async () => {
		await switchTo("basic");

		expect(fake.update).toHaveBeenCalledWith("sub_1", {
			items: [
				{ id: "si_plan", price: `price_${stripePlanLookupKey("basic", "monthly")}` },
				{ id: "si_addon", deleted: true },
			],
			proration_behavior: "create_prorations",
		});
		expect(fake.planWrites).toEqual([{ plan: "basic" }]);
		expect(fake.addonWrites).toEqual([0]);
	});

	it("keeps an annual subscription on annual pricing", async () => {
		fake.subscription.items = { data: [item("si_plan", stripePlanLookupKey("pro", "annual"))] };

		await switchTo("business");

		expect(fake.update.mock.calls[0][1].items).toEqual([
			{ id: "si_plan", price: `price_${stripePlanLookupKey("business", "annual")}` },
		]);
	});

	it("switches the plan item even when the add-on is listed first", async () => {
		fake.subscription.items = { data: [addon, proPlan] };

		await switchTo("business");

		expect(fake.update.mock.calls[0][1].items).toEqual([
			{ id: "si_plan", price: `price_${stripePlanLookupKey("business", "monthly")}` },
		]);
	});

	it("leaves the plan as it was when the upgrade payment is declined", async () => {
		fake.updateError = new Stripe.errors.StripeCardError({ type: "card_error", message: "Your card was declined." });

		await expect(switchTo("business")).rejects.toThrow(PlanPaymentError);
		expect(fake.planWrites).toEqual([]);
		expect(fake.addonWrites).toEqual([]);
	});

	it("refuses a subscription Stripe reports as unpaid, even if the webhook hasn't landed", async () => {
		fake.subscription.status = "past_due";

		await expect(switchTo("basic")).rejects.toThrow(SubscriptionNotSwitchableError);
		expect(fake.update).not.toHaveBeenCalled();
		expect(fake.planWrites).toEqual([]);
	});

	it("refuses a subscription with no plan item", async () => {
		fake.subscription.items = { data: [addon] };

		await expect(switchTo("business")).rejects.toThrow(/no plan item/);
		expect(fake.update).not.toHaveBeenCalled();
	});

	it("releases a plan change scheduled for the period end so it can't undo the switch", async () => {
		fake.subscription.schedule = "sub_sched_1";
		fake.schedule = { status: "active", metadata: { source: "@better-auth/stripe" } };

		await switchTo("business");

		expect(fake.release).toHaveBeenCalledWith("sub_sched_1");
		expect(fake.planWrites).toEqual([{ plan: "business", stripeScheduleId: null }]);
	});

	it("leaves a schedule it didn't create in place", async () => {
		fake.subscription.schedule = "sub_sched_1";
		fake.schedule = { status: "active", metadata: {} };

		await switchTo("business");

		expect(fake.release).not.toHaveBeenCalled();
		expect(fake.planWrites).toEqual([{ plan: "business" }]);
	});
});
