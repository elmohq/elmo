import { createFileRoute } from "@tanstack/react-router";
import { cn } from "@workspace/ui/lib/utils";
import { useMemo, useState } from "react";
import { BrandPromptLink } from "@/components/brand-prompt-link";
import { ALL_MODELS_VALUE, FilterBar } from "@/components/filter-bar";
import { ListPagination } from "@/components/list-pagination";
import { FilterSection, PageHeader } from "@/components/page-header";
import { PromptsFilterDropdown } from "@/components/prompts-filter-dropdown";
import { ResponseCard, ResponseCardSkeletons } from "@/components/response-card";
import { SentimentFilterCard } from "@/components/sentiment-filter";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrand } from "@/hooks/use-brands";
import { useCrispChat } from "@/hooks/use-crisp-chat";
import { joinTags, splitTags, useListFilters } from "@/hooks/use-list-filters";
import { usePromptsSummary } from "@/hooks/use-prompts-summary";
import { useResponseSearch, useResponseSentimentCounts } from "@/hooks/use-responses";
import { type SentimentSearch, useSentimentSearch, validateSentimentSearch } from "@/hooks/use-sentiment-search";
import { useSiteIcons } from "@/hooks/use-site-icons";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages.js";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/responses")({
	staticData: { crumb: m.common_responses },
	// Comma-joined IDs, like `tags`, so a filtered view stays linkable.
	validateSearch: (search: Record<string, unknown>): ResponsesSearch => ({
		prompts: typeof search.prompts === "string" && search.prompts ? search.prompts : undefined,
		...validateSentimentSearch(search),
	}),
	head: pageHead({ description: m.responses_read_and_search_every_ai_answer }),
	component: ResponsesPage,
});

interface ResponsesSearch extends SentimentSearch {
	prompts?: string;
}

function ResponsesPage() {
	const brandId = useBrandId();
	const { model, lookback, tags, countries, languages, search: query } = useListFilters();

	const { data: brand } = useBrand(brandId);
	const { launcher } = useCrispChat();
	const { domainFor } = useSiteIcons(brandId);
	const trackedTargets = brand?.trackedTargets ?? [];
	const modelParam = model === ALL_MODELS_VALUE ? undefined : model;

	const { data: promptsSummary } = usePromptsSummary(brandId, { lookback, model: modelParam });
	const availableTags = promptsSummary?.availableTags ?? [];

	const promptsParam = Route.useSearch({ select: (s) => s.prompts });
	const promptIds = useMemo(() => splitTags(promptsParam), [promptsParam]);
	const navigate = Route.useNavigate();
	const setPromptIds = (next: string[]) =>
		navigate({
			search: (prev) => ({ ...prev, prompts: joinTags(next) }),
			replace: true,
			resetScroll: false,
		});

	const { sentiment, sort, setSentiment, setSort } = useSentimentSearch();

	// A new search starts from its first page.
	const filterKey = JSON.stringify([
		query,
		lookback,
		modelParam,
		tags,
		countries,
		languages,
		promptIds,
		sentiment,
		sort,
	]);
	const [paging, setPaging] = useState({ filterKey, page: 0 });
	const page = paging.filterKey === filterKey ? paging.page : 0;
	const setPage = (next: number) => {
		setPaging({ filterKey, page: next });
		window.scrollTo({ top: 0 });
	};

	// Placeholder data is the previous page or search, still on screen while the next one loads.
	const search = { query, lookback, model: modelParam, tags, countries, languages, promptIds };
	const { data, isLoading, isPlaceholderData, error } = useResponseSearch(brandId, {
		...search,
		sentiment,
		sort,
		page,
	});
	const { data: sentimentFilterCounts } = useResponseSentimentCounts(brandId, search);

	const infoContent = <p>{m.responses_every_answer_the_ai_engines_gave()}</p>;

	const empty = emptyMessage(data, error, sentimentFilterCounts?.all);
	let content: React.ReactNode;
	if (isLoading && !data) {
		content = <ResponseCardSkeletons count={3} />;
	} else if (empty || !data) {
		content = <EmptyState message={empty ?? ""} />;
	} else {
		content = (
			<div
				// Bottom padding keeps the pager clear of the floating support chat button.
				className={cn(
					"space-y-4 transition-opacity",
					launcher === "floating" && "pb-20",
					isPlaceholderData && "opacity-50",
				)}
				aria-busy={isPlaceholderData}
			>
				{data.matches.map((match) => (
					<ResponseCard
						key={match.id}
						run={match}
						text={match.textContent}
						highlight={data.query ?? undefined}
						prompt={
							<BrandPromptLink
								promptId={match.promptId}
								search={{ tab: "responses" }}
								className="font-medium hover:underline"
							>
								{match.promptValue || m.common_untitled_prompt()}
							</BrandPromptLink>
						}
						brandName={brand?.name}
						domainFor={domainFor}
					/>
				))}
				<ListPagination page={page} pageSize={data.pageSize} totalItems={data.matchedRuns} onPageChange={setPage} />
			</div>
		);
	}

	return (
		<PageHeader
			title={m.common_responses()}
			subtitle={m.responses_every_ai_answer_to_your_prompts()}
			infoContent={infoContent}
		>
			<FilterSection>
				<FilterBar
					availableTags={availableTags}
					trackedTargets={trackedTargets}
					showSearch
					searchPlaceholder={m.responses_search_responses()}
					showModelSelector
					extraControls={
						<PromptsFilterDropdown
							prompts={promptsSummary?.prompts ?? []}
							selected={promptIds}
							onChange={setPromptIds}
						/>
					}
					resultCount={data?.matchedRuns}
					resultTotal={data?.totalRuns}
					searching={isPlaceholderData}
				/>
			</FilterSection>
			<div className="space-y-4">
				{sentimentFilterCounts && sentimentFilterCounts.all > 0 && (
					<SentimentFilterCard
						counts={sentimentFilterCounts}
						value={sentiment}
						onChange={setSentiment}
						sort={sort}
						onSortChange={setSort}
					/>
				)}
				{content}
			</div>
		</PageHeader>
	);
}

function emptyMessage(
	data: { totalRuns: number; matches: unknown[]; query: string | null } | undefined,
	error: unknown,
	/** Answers the search finds before the sentiment filter; with some, it's the filter that left none. */
	searchMatches: number | undefined,
): string | null {
	if (error && !data) return m.responses_couldnt_load_responses_right_now_reload();
	if (!data || data.totalRuns === 0) {
		return m.responses_no_responses_for_the_selected_filters();
	}
	if (data.matches.length > 0) return null;
	return data.query && !searchMatches
		? m.responses_no_responses_contain_in_this_period({ query: data.query })
		: m.responses_no_responses_match_the_selected_filters();
}

function EmptyState({ message }: { message: string }) {
	return <div className="py-12 text-center text-muted-foreground text-sm">{message}</div>;
}
