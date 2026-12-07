import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetPendingWebsite, pendingWebsite, rememberPendingWebsite } from "@/lib/pending-website";

beforeEach(() => {
	const store = new Map<string, string>();
	vi.stubGlobal("window", {
		localStorage: {
			getItem: (key: string) => store.get(key) ?? null,
			setItem: (key: string, value: string) => store.set(key, value),
			removeItem: (key: string) => store.delete(key),
		},
	});
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("pending website", () => {
	it("keeps a website from the signup link until the first brand is created", () => {
		rememberPendingWebsite(" acme.com ");
		expect(pendingWebsite()).toBe("acme.com");

		forgetPendingWebsite();
		expect(pendingWebsite()).toBeNull();
	});

	it("ignores a value that isn't a website", () => {
		rememberPendingWebsite("not a website");
		expect(pendingWebsite()).toBeNull();
	});

	it("does not throw when storage is unavailable", () => {
		vi.stubGlobal("window", {
			localStorage: {
				getItem: () => {
					throw new Error("blocked");
				},
				setItem: () => {
					throw new Error("blocked");
				},
				removeItem: () => {
					throw new Error("blocked");
				},
			},
		});

		expect(() => rememberPendingWebsite("acme.com")).not.toThrow();
		expect(pendingWebsite()).toBeNull();
	});
});
