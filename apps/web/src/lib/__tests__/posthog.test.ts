import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { sdk } = vi.hoisted(() => ({
	sdk: {
		init: vi.fn(),
		register: vi.fn(),
		has_opted_out_capturing: vi.fn(() => false),
		identify: vi.fn(),
		capture: vi.fn(),
	},
}));
vi.mock("posthog-js", () => ({ default: sdk }));

const SELF_HOSTED = { deploymentId: "install-id", deploymentMode: "local" } as const;

const fetchMock = vi.fn();

beforeEach(() => {
	vi.resetModules();
	vi.clearAllMocks();
	fetchMock.mockResolvedValue(new Response());
	vi.stubGlobal("fetch", fetchMock);
	vi.stubGlobal("window", new EventTarget());
});

afterEach(() => vi.unstubAllGlobals());

describe("self-hosted analytics", () => {
	it("sends only the event, its properties, and the install it came from", async () => {
		const { identifyUser, initAnalytics, setPersonProperties, trackEvent } = await import("../posthog");

		identifyUser("user-1", { email: "person@example.com", name: "Example Person" });
		initAnalytics({ key: "test-key", selfHosted: SELF_HOSTED }, false);
		identifyUser("user-1", { email: "person@example.com", name: "Example Person" });
		setPersonProperties({ active_prompt_count: 3 });
		trackEvent("prompts_updated", { added: 2 });

		expect(fetchMock).toHaveBeenCalledOnce();
		expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
			api_key: "test-key",
			event: "prompts_updated",
			distinct_id: "install-id",
			properties: { added: 2, app_version: expect.any(String), deployment_mode: "local" },
		});
		expect(sdk.init).not.toHaveBeenCalled();
	});

	it("ignores a failed request", async () => {
		fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
		const { initAnalytics, trackEvent } = await import("../posthog");
		initAnalytics({ key: "test-key", selfHosted: SELF_HOSTED }, false);

		expect(() => trackEvent("brand_created")).not.toThrow();
	});
});

it("identifies users on deployments we host", async () => {
	const { identifyUser, initAnalytics } = await import("../posthog");
	identifyUser("user-1", { email: "person@example.com" });
	initAnalytics({ key: "test-key" }, false);

	await vi.waitFor(() => expect(sdk.identify).toHaveBeenCalledWith("user-1", { email: "person@example.com" }));
	expect(fetchMock).not.toHaveBeenCalled();
});

it("sends nothing when analytics is not configured", async () => {
	const { identifyUser, trackEvent } = await import("../posthog");
	identifyUser("user-1", { email: "person@example.com" });
	trackEvent("brand_created");

	expect(fetchMock).not.toHaveBeenCalled();
	expect(sdk.init).not.toHaveBeenCalled();
});
