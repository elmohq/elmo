import type { QueryClient } from "@tanstack/react-query";
import { listOrganizationsFn } from "@/server/organizations";

export const organizationsQuery = {
	queryKey: ["organizations"] as const,
	queryFn: () => listOrganizationsFn(),
	staleTime: 60_000,
};

/**
 * Fetched with the query's own options rather than invalidated: a list the
 * server rendered reaches the browser without a queryFn, so a refetch of it
 * fails and retries for seconds before the caller can move on. Fetching also
 * re-reads it when nothing observes it, which the pages that create an
 * organization or a brand rely on, since they render outside the shell.
 */
export async function invalidateOrganizations(queryClient: QueryClient): Promise<void> {
	await queryClient.prefetchQuery({ ...organizationsQuery, staleTime: 0 });
}
