import { useQuery } from "@tanstack/react-query";
import { useResolvedBrandId } from "@/hooks/use-brand-id";
import type { LookbackPeriod } from "@/lib/lookback";
import { browserTimezone } from "@/lib/viewer-timezone";
import { getDashboardSummaryFn } from "@/server/dashboard";

export interface DashboardFilters {
	lookback: LookbackPeriod;
	model?: string;
	tags?: string[];
	countries?: string[];
	languages?: string[];
}

export const dashboardKeys = {
	all: ["dashboard"] as const,
	summary: (brandId: string, filters: DashboardFilters) => [...dashboardKeys.all, "summary", brandId, filters] as const,
};

export function useDashboardSummary(brandId?: string, filters: DashboardFilters = { lookback: "1m" }) {
	const resolvedBrandId = useResolvedBrandId(brandId);

	const query = useQuery({
		queryKey: dashboardKeys.summary(resolvedBrandId || "", filters),
		queryFn: () =>
			getDashboardSummaryFn({
				data: {
					brandId: resolvedBrandId!,
					lookback: filters.lookback,
					model: filters.model,
					tags: filters.tags?.join(","),
					countries: filters.countries?.join(","),
					languages: filters.languages?.join(","),
					timezone: browserTimezone(),
				},
			}),
		enabled: !!resolvedBrandId,
		staleTime: 30_000,
		refetchOnWindowFocus: true,
		refetchOnReconnect: true,
		refetchInterval: 60_000,
		placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[2] === resolvedBrandId ? prev : undefined),
	});

	return {
		data: query.data,
		isLoading: query.isLoading,
		isPlaceholderData: query.isPlaceholderData,
		error: query.error,
		refetch: query.refetch,
	};
}
