import { beforeEach, describe, expect, it, vi } from "vitest";

const DEMO_USER = "demo-user";

const client = {
	init: vi.fn(),
	capture: vi.fn(),
	identify: vi.fn(),
	register: vi.fn(),
	reset: vi.fn(),
	get_distinct_id: vi.fn(() => "visitor"),
	has_opted_out_capturing: () => false,
	opt_in_capturing: vi.fn(),
	opt_out_capturing: vi.fn(),
};

let answerConsent: (allowed: boolean) => void;

vi.mock("posthog-js", () => ({ default: client }));
vi.mock("@workspace/ui/lib/cookie-consent", () => ({
	onAnalyticsConsent: (_required: boolean, apply: (allowed: boolean) => void) => {
		answerConsent = apply;
		return () => {};
	},
}));

function memoryStorage() {
	const items = new Map<string, string>();
	return {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value),
	};
}

async function loadAnalytics() {
	vi.resetModules();
	return import("../posthog");
}

async function start(analytics: Awaited<ReturnType<typeof loadAnalytics>>, allowed: boolean) {
	analytics.initAnalytics("key", true);
	answerConsent(allowed);
	if (allowed) await vi.waitFor(() => expect(client.register).toHaveBeenCalled());
}

describe("product analytics", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		client.get_distinct_id.mockReturnValue("visitor");
		vi.stubGlobal("window", { localStorage: memoryStorage() });
	});

	it("keeps an event fired before analytics starts", async () => {
		const analytics = await loadAnalytics();
		analytics.trackEvent("signup_started", { method: "email" });
		await start(analytics, true);
		expect(client.capture).toHaveBeenCalledWith("signup_started", { method: "email" });
	});

	it("never records what a visitor did before they consented", async () => {
		const analytics = await loadAnalytics();
		analytics.trackEvent("before_answer");
		await start(analytics, false);
		analytics.trackEvent("while_declined");
		answerConsent(true);
		await vi.waitFor(() => expect(client.register).toHaveBeenCalled());
		expect(client.capture).not.toHaveBeenCalled();
	});

	it("records a milestone once per account, across reloads", async () => {
		for (let visit = 0; visit < 2; visit++) {
			client.register.mockClear();
			const analytics = await loadAnalytics();
			await start(analytics, true);
			analytics.trackEventOnce("signup_completed", "user-1");
		}
		expect(client.capture).toHaveBeenCalledTimes(1);
	});

	it("does not use up a milestone while the visitor has declined", async () => {
		const analytics = await loadAnalytics();
		await start(analytics, false);
		analytics.trackEventOnce("signup_completed", "user-1");
		answerConsent(true);
		await vi.waitFor(() => expect(client.register).toHaveBeenCalled());
		analytics.trackEventOnce("signup_completed", "user-1");
		expect(client.capture).toHaveBeenCalledTimes(1);
	});

	it("releases only browsers identified as the shared demo account", async () => {
		const analytics = await loadAnalytics();
		analytics.stayAnonymous(DEMO_USER);
		await start(analytics, true);
		expect(client.reset).not.toHaveBeenCalled();

		client.get_distinct_id.mockReturnValue(DEMO_USER);
		analytics.stayAnonymous(DEMO_USER);
		expect(client.reset).toHaveBeenCalledOnce();
		expect(client.identify).not.toHaveBeenCalled();
	});
});
