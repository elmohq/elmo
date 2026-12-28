import { dehydrate, hydrate, QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { invalidateOrganizations, organizationsQuery } from "@/lib/organizations/queries";
import { listOrganizationsFn } from "@/server/organizations";

vi.mock("@/server/organizations", () => ({ listOrganizationsFn: vi.fn() }));

const listed = (organizations: string[]) => ({ signedIn: true, organizations }) as never;

describe("invalidateOrganizations", () => {
	beforeEach(() => {
		vi.mocked(listOrganizationsFn).mockResolvedValue(listed(["before"]));
	});

	it("re-reads the list even with nothing observing it", async () => {
		const queryClient = new QueryClient();
		await queryClient.ensureQueryData(organizationsQuery);
		vi.mocked(listOrganizationsFn).mockResolvedValue(listed(["after"]));

		await invalidateOrganizations(queryClient);

		expect(await queryClient.ensureQueryData(organizationsQuery)).toEqual(listed(["after"]));
	});

	it("re-reads a list the server rendered, without waiting out retries", async () => {
		const server = new QueryClient();
		await server.ensureQueryData(organizationsQuery);
		const browser = new QueryClient();
		hydrate(browser, dehydrate(server));
		vi.mocked(listOrganizationsFn).mockResolvedValue(listed(["after"]));

		await invalidateOrganizations(browser);

		expect(await browser.ensureQueryData(organizationsQuery)).toEqual(listed(["after"]));
	});
});
