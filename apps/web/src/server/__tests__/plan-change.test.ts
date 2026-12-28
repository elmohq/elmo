import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	subscription: null as { stripeSubscriptionId: string | null; status: string; plan: string } | null,
	changeSubscriptionPlan: vi.fn(async () => {}),
	PlanPaymentError: class extends Error {},
	SubscriptionNotSwitchableError: class extends Error {},
}));

vi.mock("@workspace/deployment/billing", () => ({
	changeSubscriptionPlan: mocks.changeSubscriptionPlan,
	PlanPaymentError: mocks.PlanPaymentError,
	SubscriptionNotSwitchableError: mocks.SubscriptionNotSwitchableError,
}));
vi.mock("@workspace/lib/entitlements", () => ({
	getOrgBillingState: async () => ({ subscription: mocks.subscription }),
}));

const { changeOrganizationPlan } = await import("../plan-change");

const admin = { id: "org_1", role: "admin" };

describe("changeOrganizationPlan", () => {
	beforeEach(() => {
		mocks.changeSubscriptionPlan.mockClear();
		mocks.subscription = { stripeSubscriptionId: "sub_1", status: "active", plan: "pro" };
	});

	it("switches an active subscription to the requested plan", async () => {
		await changeOrganizationPlan(admin, "business", "pro");
		expect(mocks.changeSubscriptionPlan).toHaveBeenCalledWith({
			stripeSubscriptionId: "sub_1",
			organizationId: "org_1",
			plan: "business",
		});
	});

	it("switches a subscription that is still in its trial", async () => {
		mocks.subscription = { stripeSubscriptionId: "sub_1", status: "trialing", plan: "pro" };
		await changeOrganizationPlan(admin, "basic", "pro");
		expect(mocks.changeSubscriptionPlan).toHaveBeenCalledOnce();
	});

	it("refuses members who aren't admins", async () => {
		await expect(changeOrganizationPlan({ id: "org_1", role: "member" }, "business", "pro")).rejects.toThrow(/admins/);
		expect(mocks.changeSubscriptionPlan).not.toHaveBeenCalled();
	});

	it.each(["past_due", "canceled", "incomplete"])("refuses a %s subscription", async (status) => {
		mocks.subscription = { stripeSubscriptionId: "sub_1", status, plan: "pro" };
		await expect(changeOrganizationPlan(admin, "business", "pro")).rejects.toThrow(/active subscription/);
		expect(mocks.changeSubscriptionPlan).not.toHaveBeenCalled();
	});

	it("refuses an org with no subscription", async () => {
		mocks.subscription = null;
		await expect(changeOrganizationPlan(admin, "business", "pro")).rejects.toThrow(/active subscription/);
	});

	it("tells the customer their plan is unchanged when the payment is declined", async () => {
		mocks.changeSubscriptionPlan.mockRejectedValueOnce(new mocks.PlanPaymentError("declined"));
		await expect(changeOrganizationPlan(admin, "business", "pro")).rejects.toThrow(/your plan hasn't changed/);
	});

	it("refuses when Stripe says the subscription is no longer in good standing", async () => {
		mocks.changeSubscriptionPlan.mockRejectedValueOnce(new mocks.SubscriptionNotSwitchableError("past_due"));
		await expect(changeOrganizationPlan(admin, "business", "pro")).rejects.toThrow(/active subscription/);
	});

	it("keeps internal error details from the customer", async () => {
		mocks.changeSubscriptionPlan.mockRejectedValueOnce(new Error("price_123 is misconfigured"));
		await expect(changeOrganizationPlan(admin, "business", "pro")).rejects.toThrow("Could not change the plan");
	});

	it("refuses when the plan changed after the customer reviewed the switch", async () => {
		mocks.subscription = { stripeSubscriptionId: "sub_1", status: "active", plan: "starter" };
		await expect(changeOrganizationPlan(admin, "pro", "business")).rejects.toThrow(/Refresh/);
		expect(mocks.changeSubscriptionPlan).not.toHaveBeenCalled();
	});

	it("leaves Stripe alone when the org is already on the plan", async () => {
		await changeOrganizationPlan(admin, "pro", "pro");
		expect(mocks.changeSubscriptionPlan).not.toHaveBeenCalled();
	});
});
