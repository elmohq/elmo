import { describe, expect, it } from "vitest";
import { describePlan, resolveBrandStatus, statusGroup } from "@/lib/admin/brand-status";

const paying = {
	brandEnabled: true,
	enabledPrompts: 5,
	enabledModels: null,
	firstPoolPosition: 1,
	entitlements: { standing: "active" as const, maxPrompts: 50 },
	subscriptionStatus: "active",
	health: { trackedPrompts: 5, latePrompts: 0 },
};
const lateHealth = { trackedPrompts: 5, latePrompts: 3 };

describe("resolveBrandStatus", () => {
	it("reads late prompts as late only for an account that is owed runs", () => {
		expect(resolveBrandStatus({ ...paying, health: lateHealth })).toBe("late");
		const none = { ...paying, health: lateHealth, entitlements: { standing: "none" as const, maxPrompts: 0 } };
		expect(resolveBrandStatus({ ...none, subscriptionStatus: "canceled" })).toBe("churned");
		expect(resolveBrandStatus({ ...none, subscriptionStatus: "unpaid" })).toBe("payment_paused");
		expect(resolveBrandStatus({ ...none, subscriptionStatus: "incomplete" })).toBe("no_plan");
		expect(resolveBrandStatus({ ...none, subscriptionStatus: null })).toBe("no_plan");
		expect(
			resolveBrandStatus({ ...paying, health: lateHealth, entitlements: { standing: "paused", maxPrompts: 0 } }),
		).toBe("payment_paused");
	});

	it("still expects runs through the past-due grace period", () => {
		const grace = {
			...paying,
			entitlements: { standing: "grace" as const, maxPrompts: 50 },
			subscriptionStatus: "past_due",
		};
		expect(resolveBrandStatus({ ...grace, health: lateHealth })).toBe("late");
	});

	it("judges a self-hosted brand on its runs alone", () => {
		expect(resolveBrandStatus({ ...paying, subscriptionStatus: null })).toBe("on_schedule");
	});

	it("explains brands that are idle on purpose", () => {
		expect(resolveBrandStatus({ ...paying, brandEnabled: false, health: lateHealth })).toBe("brand_disabled");
		expect(resolveBrandStatus({ ...paying, enabledPrompts: 0, health: null })).toBe("no_prompts");
	});

	it("flags a brand that should run but has nothing to run", () => {
		const status = resolveBrandStatus({ ...paying, health: { trackedPrompts: 0, latePrompts: 0 } });
		expect(status).toBe("unscheduled");
		expect(statusGroup(status)).toBe("attention");
	});

	it("doesn't flag a brand that has nothing to run by its own setup", () => {
		const idle = { ...paying, health: { trackedPrompts: 0, latePrompts: 0 } };
		expect(resolveBrandStatus({ ...idle, enabledModels: [] })).toBe("no_platforms");
		expect(resolveBrandStatus({ ...idle, firstPoolPosition: 51 })).toBe("over_prompt_limit");
		expect(resolveBrandStatus({ ...idle, firstPoolPosition: 50 })).toBe("unscheduled");
		const unlimited = { standing: "active" as const, maxPrompts: null };
		expect(resolveBrandStatus({ ...idle, firstPoolPosition: 51, entitlements: unlimited })).toBe("unscheduled");
	});

	it("doesn't call an unchecked brand healthy or late", () => {
		expect(resolveBrandStatus({ ...paying, health: null })).toBe("awaiting_check");
	});
});

describe("describePlan", () => {
	const subscription = {
		plan: "pro",
		status: "active",
		periodEnd: new Date("2026-05-01T00:00:00Z"),
		endedAt: null,
		canceledAt: null,
		cancelAtPeriodEnd: false,
		cancelAt: null,
	};

	it("keeps naming the plan a churned account left, and when", () => {
		const canceled = { ...subscription, status: "canceled", endedAt: new Date("2026-04-02T00:00:00Z") };
		expect(describePlan({ standing: "none", planKey: null }, canceled)).toEqual({
			key: "pro",
			state: "canceled",
			date: "2026-04-02T00:00:00.000Z",
		});
	});

	it("shows a scheduled cancellation before it takes effect", () => {
		const ending = { ...subscription, cancelAtPeriodEnd: true };
		expect(describePlan({ standing: "active", planKey: "pro" }, ending)).toEqual({
			key: "pro",
			state: "canceling",
			date: "2026-05-01T00:00:00.000Z",
		});
	});

	it("doesn't date a failed payment by a billing period that may still be running", () => {
		const unpaid = { ...subscription, status: "past_due" };
		expect(describePlan({ standing: "grace", planKey: "pro" }, unpaid)).toMatchObject({
			state: "past_due",
			date: null,
		});
		expect(describePlan({ standing: "paused", planKey: null }, unpaid)).toMatchObject({ state: "paused", date: null });
	});

	it("doesn't credit an abandoned checkout with a plan", () => {
		const abandoned = { ...subscription, status: "incomplete" };
		expect(describePlan({ standing: "none", planKey: null }, abandoned)).toEqual({
			key: null,
			state: "none",
			date: null,
		});
	});
});
