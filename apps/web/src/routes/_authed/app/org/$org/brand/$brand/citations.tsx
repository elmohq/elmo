import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { extractDomain } from "@workspace/lib/citations/domain-categories";
import { Card, CardContent, CardHeader } from "@workspace/ui/components/card";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { useMemo } from "react";
import { CitationsDisplay } from "@/components/citations-display";
import { ALL_MODELS_VALUE } from "@/components/filter-bar";
import { FilteredListShell } from "@/components/filtered-list-shell";
import { PageHeader } from "@/components/page-header";
import { RichMessage } from "@/components/rich-message";
import { useBrandId } from "@/hooks/use-brand-id";
import { brandKeys, useBrand } from "@/hooks/use-brands";
import { citationKeys, useCitations } from "@/hooks/use-citations";
import { dashboardKeys } from "@/hooks/use-dashboard-summary";
import { useListFilters } from "@/hooks/use-list-filters";
import { useBrandParams } from "@/hooks/use-route-params";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages.js";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/citations")({
	staticData: { crumb: m.common_citations },
	head: pageHead({ description: m.citations_see_which_sources_llms_cite_in }),
	component: CitationsPage,
});

function CitationsPage() {
	const brandParams = useBrandParams();
	const brandId = useBrandId();
	const queryClient = useQueryClient();

	const filters = useListFilters();

	const { data: brand } = useBrand(brandId);
	const trackedTargets = brand?.trackedTargets ?? [];

	const modelParam = filters.model === ALL_MODELS_VALUE ? undefined : filters.model;
	const citationFilters = {
		lookback: filters.lookback,
		tags: filters.tags.length > 0 ? filters.tags : undefined,
		countries: filters.countries,
		languages: filters.languages,
		model: modelParam,
	};
	const { data: citationData, isLoading, error: citationsError } = useCitations(brandId, citationFilters);
	const tagsKey = filters.tags.join(",");

	const competitors = citationData?.competitors;
	const flowSource = useMemo(
		() => ({
			brandId,
			filters: {
				lookback: filters.lookback,
				tags: tagsKey ? tagsKey.split(",") : undefined,
				countries: filters.countries,
				languages: filters.languages,
				model: modelParam,
			},
			brandDomains: [brand?.website ?? "", ...(brand?.additionalDomains ?? [])].map(extractDomain).filter(Boolean),
			competitorDomains: (competitors ?? []).flatMap((c) => c.domains.map(extractDomain)),
			modelOrder: [...new Set((brand?.trackedTargets ?? []).map((target) => target.model))],
		}),
		[brandId, filters.lookback, tagsKey, filters.countries, filters.languages, modelParam, brand, competitors],
	);

	const infoContent = (
		<>
			<p className="mb-2">{m.citations_citations_are_the_links_and_sources()}</p>
			<p>
				<RichMessage
					message={m.citations_competitor_domains_are_only_those_youve_added}
					tags={{
						competitor: (children) => <strong>{children}</strong>,
						link: (children) => (
							<Link to="/app/org/$org/brand/$brand/settings/competitors" params={brandParams} className="underline">
								{children}
							</Link>
						),
					}}
				/>
			</p>
		</>
	);

	const showFullSkeleton = isLoading && !citationData;

	return (
		<PageHeader
			title={m.common_citations()}
			subtitle={m.citations_see_which_sources_llms_cite_when()}
			infoContent={infoContent}
		>
			<FilteredListShell
				filters={filters}
				availableTags={citationData?.availableTags || []}
				trackedTargets={trackedTargets}
				showModelSelector
				isLoading={showFullSkeleton}
				loadingState={
					<Card>
						<CardHeader>
							<Skeleton className="h-6 w-48" />
						</CardHeader>
						<CardContent>
							<div className="space-y-4">
								<Skeleton className="h-4 w-3/4" />
								<Skeleton className="h-4 w-1/2" />
								<Skeleton className="h-4 w-2/3" />
							</div>
						</CardContent>
					</Card>
				}
				isError={Boolean(citationsError) || !citationData}
				errorState={
					<Card>
						<CardContent className="pt-6">
							<div className="text-red-600 text-sm bg-red-50 p-3 rounded-md">
								{m.citations_failed_to_load_citation_data_please()}
							</div>
						</CardContent>
					</Card>
				}
				totalCount={citationData?.totalCitations}
				noMatchesTitle={m.citations_no_citations_found_for_the_selected()}
				noMatchesDescription={m.citations_try_adjusting_your_filters_or_time()}
				emptyState={
					<Card>
						<CardContent className="pt-6">
							<div className="text-muted-foreground text-center py-8">
								{m.citations_no_citations_found_citations_are_only()}
							</div>
						</CardContent>
					</Card>
				}
			>
				{citationData && (
					<CitationsDisplay
						citationData={citationData}
						brandId={brandId}
						brandName={brand?.name}
						showStats={true}
						maxDomains={10}
						maxUrls={20}
						days={citationData.days}
						listSource={{ brandId, filters: citationFilters }}
						flowSource={flowSource}
						onCompetitorAdded={() => {
							queryClient.invalidateQueries({ queryKey: citationKeys.all });
							queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
							queryClient.invalidateQueries({ queryKey: brandKeys.competitors(brandId) });
							queryClient.invalidateQueries({ queryKey: brandKeys.detail(brandId) });
						}}
					/>
				)}
			</FilteredListShell>
		</PageHeader>
	);
}
