import { useQuery } from "@tanstack/react-query";
import { useResolvedBrandId } from "@/hooks/use-brand-id";
import type { LookbackPeriod } from "@/lib/lookback";
import { browserTimezone } from "@/lib/viewer-timezone";
import { getCompetitiveLandscapeFn, getShareOfVoiceFn } from "@/server/analysis";

export interface ShareOfVoiceFilters {
	lookback?: LookbackPeriod;
	model?: string;
	/** Tag filter (resolved to prompt IDs server-side, like the visibility page). */
	tags?: string[];
	countries?: string[];
	languages?: string[];
	promptIds?: string[];
}

const shareOfVoiceKeys = {
	all: ["share-of-voice"] as const,
	list: (brandId: string, filters?: ShareOfVoiceFilters) => [...shareOfVoiceKeys.all, brandId, filters] as const,
};

export function shareOfVoiceRequestData(brandId: string, filters: ShareOfVoiceFilters | undefined) {
	return {
		brandId,
		lookback: filters?.lookback ?? "1m",
		model: filters?.model,
		tags: filters?.tags?.join(","),
		countries: filters?.countries?.join(","),
		languages: filters?.languages?.join(","),
		prompts: filters?.promptIds?.join(","),
		timezone: browserTimezone(),
	};
}

export function useShareOfVoice(brandId?: string, filters?: ShareOfVoiceFilters) {
	const resolvedBrandId = useResolvedBrandId(brandId);

	const query = useQuery({
		queryKey: shareOfVoiceKeys.list(resolvedBrandId || "", filters),
		queryFn: () =>
			getShareOfVoiceFn({
				data: shareOfVoiceRequestData(resolvedBrandId!, filters),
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

export function useCompetitiveLandscape(brandId?: string, filters?: ShareOfVoiceFilters) {
	const resolvedBrandId = useResolvedBrandId(brandId);
	return useQuery({
		queryKey: [...shareOfVoiceKeys.all, "landscape", resolvedBrandId || "", filters] as const,
		queryFn: () =>
			getCompetitiveLandscapeFn({
				data: shareOfVoiceRequestData(resolvedBrandId!, filters),
			}),
		enabled: !!resolvedBrandId,
		staleTime: 30_000,
		placeholderData: (prev) => prev,
	});
}
