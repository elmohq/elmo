import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveCrispWebsiteId, resolveSelfHosted } from "../config";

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

describe("resolveSelfHosted", () => {
	it.each(["cloud", "demo"])("is unset in %s mode", (mode) => {
		vi.stubEnv("DEPLOYMENT_MODE", mode);

		expect(resolveSelfHosted()).toBeUndefined();
	});

	it.each(["local", "whitelabel"])("returns the deployment ID in %s mode, even when read-only", (mode) => {
		vi.stubEnv("DEPLOYMENT_MODE", mode);
		vi.stubEnv("READ_ONLY", "true");
		vi.stubEnv("DEPLOYMENT_ID", "install-id");

		expect(resolveSelfHosted()).toEqual({ deploymentId: "install-id" });
	});
});
