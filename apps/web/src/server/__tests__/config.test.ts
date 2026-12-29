import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveCrispWebsiteId, resolvePosthogConfig } from "../config";

afterEach(() => vi.unstubAllEnvs());

describe("resolveCrispWebsiteId", () => {
	it.each(["cloud", "demo"])("returns a website ID in %s mode", (mode) => {
		vi.stubEnv("DEPLOYMENT_MODE", mode);

		expect(resolveCrispWebsiteId()).toBeTruthy();
	});

	it.each(["local", "whitelabel"])("returns nothing in %s mode", (mode) => {
		vi.stubEnv("DEPLOYMENT_MODE", mode);

		expect(resolveCrispWebsiteId()).toBeUndefined();
	});

	// READ_ONLY makes a local deployment resolve to mode "demo".
	it("returns nothing for a read-only local deployment", () => {
		vi.stubEnv("DEPLOYMENT_MODE", "local");
		vi.stubEnv("READ_ONLY", "true");

		expect(resolveCrispWebsiteId()).toBeUndefined();
	});
});

describe("resolvePosthogConfig", () => {
	beforeEach(() => {
		vi.stubEnv("DISABLE_TELEMETRY", undefined);
		vi.stubEnv("READ_ONLY", undefined);
		vi.stubEnv("DEPLOYMENT_ID", "install-id");
	});

	it.each(["cloud", "demo"])("uses full analytics in %s mode", (mode) => {
		vi.stubEnv("DEPLOYMENT_MODE", mode);

		expect(resolvePosthogConfig()).toEqual({ key: expect.any(String) });
	});

	it.each(["local", "whitelabel"])("keys events to the install in %s mode", (mode) => {
		vi.stubEnv("DEPLOYMENT_MODE", mode);

		expect(resolvePosthogConfig()?.selfHosted).toEqual({ deploymentId: "install-id" });
	});

	it("treats a read-only local deployment as self-hosted", () => {
		vi.stubEnv("DEPLOYMENT_MODE", "local");
		vi.stubEnv("READ_ONLY", "true");

		expect(resolvePosthogConfig()?.selfHosted).toBeDefined();
	});

	it("stays anonymous on a self-hosted install without a deployment ID", () => {
		vi.stubEnv("DEPLOYMENT_MODE", "local");
		vi.stubEnv("DEPLOYMENT_ID", undefined);

		expect(resolvePosthogConfig()?.selfHosted).toEqual({ deploymentId: undefined });
	});

	it.each(["cloud", "demo", "local", "whitelabel"])("sends nothing in %s mode when telemetry is disabled", (mode) => {
		vi.stubEnv("DEPLOYMENT_MODE", mode);
		vi.stubEnv("DISABLE_TELEMETRY", "1");
		vi.stubEnv("VITE_POSTHOG_KEY", "example-project-key");

		expect(resolvePosthogConfig()).toBeUndefined();
	});
});
