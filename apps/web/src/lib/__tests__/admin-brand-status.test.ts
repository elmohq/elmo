import { describe, expect, it } from "vitest";
import { describePlan, resolveBrandStatus, statusGroup } from "@/lib/admin/brand-status";

const paying = {
	brandEnabled: true,
	enabledPrompts: 5,
	enabledModels: null,
	isPastPromptLimit: false,
	entitlements: { standing: "active" as const },
	subscriptionStatus: "active",
	trackedPrompts: 5,
	latePrompts: 0,
};

describe("resolveBrandStatus", () => {
	it("reads late prompts as late only for an account that is owed runs", () => {
		expect(resolveBrandStatus({ ...paying, latePrompts: 3 })).toBe("late");
		const none = { ...paying, latePrompts: 3, entitlements: { standing: "none" as const } };
		expect(resolveBrandStatus({ ...none, subscriptionStatus: "canceled" })).toBe("churned");
		expect(resolveBrandStatus({ ...none, subscriptionStatus: "unpaid" })).toBe("payment_paused");
		expect(resolveBrandStatus({ ...none, subscriptionStatus: "incomplete" })).toBe("no_plan");
		expect(resolveBrandStatus({ ...none, subscriptionStatus: null })).toBe("no_plan");
		expect(resolveBrandStatus({ ...paying, latePrompts: 3, entitlements: { standing: "paused" } })).toBe(
			"payment_paused",
		);
	});

	it("still expects runs through the past-due grace period", () => {
		const grace = {
			...paying,
			entitlements: { standing: "grace" as const },
			subscriptionStatus: "past_due",
		};
		expect(resolveBrandStatus({ ...grace, latePrompts: 3 })).toBe("late");
	});

	it("judges a self-hosted brand on its runs alone", () => {
		expect(resolveBrandStatus({ ...paying, subscriptionStatus: null })).toBe("on_schedule");
	});

	it("explains brands that are idle on purpose", () => {
		expect(resolveBrandStatus({ ...paying, brandEnabled: false, latePrompts: 3 })).toBe("brand_disabled");
		expect(resolveBrandStatus({ ...paying, enabledPrompts: 0, trackedPrompts: 0 })).toBe("no_prompts");
	});

	it("flags a brand that should run but has nothing to run", () => {
		const status = resolveBrandStatus({ ...paying, trackedPrompts: 0 });
		expect(status).toBe("unscheduled");
		expect(statusGroup(status)).toBe("attention");
	});

	it("doesn't flag a brand that has nothing to run by its own setup", () => {
		const idle = { ...paying, trackedPrompts: 0 };
		expect(resolveBrandStatus({ ...idle, enabledModels: [] })).toBe("no_platforms");
		expect(resolveBrandStatus({ ...idle, isPastPromptLimit: true })).toBe("over_prompt_limit");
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
