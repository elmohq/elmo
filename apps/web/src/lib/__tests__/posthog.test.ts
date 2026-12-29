import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { sdk } = vi.hoisted(() => ({
	sdk: {
		init: vi.fn(),
		register: vi.fn(),
		has_opted_out_capturing: vi.fn(() => false),
		get_property: vi.fn(),
		identify: vi.fn(),
		reset: vi.fn(),
		capture: vi.fn(),
	},
}));
vi.mock("posthog-js", () => ({ default: sdk }));

const toRoutePattern = () => "/app/org/$org";

beforeEach(() => {
	vi.resetModules();
	vi.clearAllMocks();
	sdk.get_property.mockReturnValue(undefined);
	vi.stubGlobal("window", Object.assign(new EventTarget(), { location: { host: "elmo.example.com" } }));
});

afterEach(() => vi.unstubAllGlobals());

async function start(selfHosted?: { deploymentId?: string }) {
	const posthog = await import("../posthog");
	posthog.identifyUser("user-1", { email: "person@example.com" });
	posthog.initAnalytics({ key: "test-key", selfHosted }, false, toRoutePattern);
	await vi.waitFor(() => expect(sdk.register).toHaveBeenCalled());
	return posthog;
}

describe("self-hosted analytics", () => {
	it("identifies the install and never the user", async () => {
		const { identifyUser, trackEvent } = await start({ deploymentId: "install-id" });
		identifyUser("user-1", { email: "person@example.com" });
		trackEvent("brand_created", { has_website: true });

		expect(sdk.identify.mock.calls).toEqual([["install-id"]]);
		expect(sdk.capture).toHaveBeenCalledWith("brand_created", { has_website: true });
	});

	it("identifies nobody without a deployment ID", async () => {
		await start({});

		expect(sdk.identify).not.toHaveBeenCalled();
	});

	it("forgets a user identified by an older version", async () => {
		sdk.get_property.mockReturnValue("user-1");
		await start({ deploymentId: "install-id" });

		expect(sdk.reset).toHaveBeenCalledWith(true);
	});

	it("keeps the browser's identity once it belongs to the install", async () => {
		sdk.get_property.mockReturnValue("install-id");
		await start({ deploymentId: "install-id" });

		expect(sdk.reset).not.toHaveBeenCalled();
	});
});

it("identifies users on deployments we host", async () => {
	await start();

	expect(sdk.identify).toHaveBeenCalledWith("user-1", { email: "person@example.com" });
});
