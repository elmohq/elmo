import { useQuery } from "@tanstack/react-query";
import { useResolvedBrandId } from "@/hooks/use-brand-id";
import type { LookbackPeriod } from "@/lib/lookback";
import { browserTimezone } from "@/lib/viewer-timezone";
import { getQueryFanoutFn } from "@/server/query-fanout";

export interface QueryFanoutFilters {
	lookback?: LookbackPeriod;
	model?: string;
	tags?: string[];
	countries?: string[];
	languages?: string[];
	/** The Prompts filter; unlike `promptIds`, lists keep their caps. */
	prompts?: string[];
	/** Scope to these prompts (prompt-details Web Queries tab) — lists come back uncapped. */
	promptIds?: string[];
}

const queryFanoutKeys = {
	all: ["query-fanout"] as const,
	list: (brandId: string, filters?: QueryFanoutFilters) => [...queryFanoutKeys.all, brandId, filters] as const,
};

export function useQueryFanout(brandId?: string, filters?: QueryFanoutFilters) {
	const resolvedBrandId = useResolvedBrandId(brandId);

	const query = useQuery({
		queryKey: queryFanoutKeys.list(resolvedBrandId || "", filters),
		queryFn: () =>
			getQueryFanoutFn({
				data: {
					brandId: resolvedBrandId!,
					lookback: filters?.lookback ?? "1m",
					model: filters?.model,
					tags: filters?.tags?.join(","),
					countries: filters?.countries?.join(","),
					languages: filters?.languages?.join(","),
					prompts: filters?.prompts?.join(","),
					promptIds: filters?.promptIds,
					timezone: browserTimezone(),
				},
			}),
		enabled: !!resolvedBrandId,
		staleTime: 30_000,
		placeholderData: (prev) => prev,
	});

	return {
		data: query.data,
		isLoading: query.isLoading,
		error: query.error,
		refetch: query.refetch,
	};
}
