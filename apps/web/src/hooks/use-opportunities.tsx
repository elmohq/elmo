import { useQuery } from "@tanstack/react-query";
import { useResolvedBrandId } from "@/hooks/use-brand-id";
import { browserTimezone } from "@/lib/viewer-timezone";
import { getOpportunitiesFn } from "@/server/opportunities-fn";

const opportunitiesKeys = {
	all: ["opportunities-report"] as const,
	detail: (brandId: string) => [...opportunitiesKeys.all, brandId] as const,
};

/**
 * Opportunities AEO report. The server returns a stored report and regenerates it
 * only when the latest is stale, so this is held for the session (staleTime:
 * Infinity, no refetch-on-focus) rather than refetched.
 */
export function useOpportunities(brandId?: string) {
	const resolvedBrandId = useResolvedBrandId(brandId);

	const query = useQuery({
		queryKey: opportunitiesKeys.detail(resolvedBrandId || ""),
		queryFn: () =>
			getOpportunitiesFn({
				data: { brandId: resolvedBrandId!, timezone: browserTimezone() },
			}),
		enabled: !!resolvedBrandId,
		staleTime: Number.POSITIVE_INFINITY,
		refetchOnWindowFocus: false,
		retry: false,
	});

	return {
		data: query.data,
		isLoading: query.isLoading,
		error: query.error,
		refetch: query.refetch,
	};
}
