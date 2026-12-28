import { useQuery } from "@tanstack/react-query";
import { useResolvedBrandId } from "@/hooks/use-brand-id";
import { type ShareOfVoiceFilters, shareOfVoiceRequestData } from "@/hooks/use-share-of-voice";
import { getBrandSentimentFn } from "@/server/analysis";

export function useBrandSentiment(brandId?: string, filters?: ShareOfVoiceFilters) {
	const resolvedBrandId = useResolvedBrandId(brandId);
	return useQuery({
		queryKey: ["brand-sentiment", resolvedBrandId || "", filters] as const,
		queryFn: () =>
			getBrandSentimentFn({
				data: shareOfVoiceRequestData(resolvedBrandId!, filters),
			}),
		enabled: !!resolvedBrandId,
		staleTime: 30_000,
		placeholderData: (prev) => prev,
	});
}
