import { IconInfoCircle } from "@tabler/icons-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { Market } from "@workspace/config/markets";
import { Badge } from "@workspace/ui/components/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Separator } from "@workspace/ui/components/separator";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { useCallback, useEffect, useMemo, useState } from "react";
import { type CitationData, CitationsDisplay } from "@/components/citations-display";
import {
	InfoTip,
	QueryWordsSection,
	UnknownQueriesNote,
	type VariationModelCount,
	VariationsList,
} from "@/components/fanout-sections";
import { ListPagination } from "@/components/list-pagination";
import { LookbackSelector, useLookbackPeriod } from "@/components/lookback-selector";
import { ProgressBarChart } from "@/components/progress-bar-chart";
import { type PromptVariant, PromptVariantsMenu } from "@/components/prompt-variants";
import { ResponseCard, ResponseCardSkeletons } from "@/components/response-card";
import { SentimentFilterCard } from "@/components/sentiment-filter";
import { SiteIcon } from "@/components/site-icon";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrand } from "@/hooks/use-brands";
import { joinTags, splitTags } from "@/hooks/use-list-filters";
import { usePromptRunsOnly } from "@/hooks/use-prompt-runs-only";
import { usePromptStats } from "@/hooks/use-prompt-stats";
import { useQueryFanout } from "@/hooks/use-query-fanout";
import { useBrandParams } from "@/hooks/use-route-params";
import { type SentimentSearch, useSentimentSearch, validateSentimentSearch } from "@/hooks/use-sentiment-search";
import { useSiteIcons } from "@/hooks/use-site-icons";
import { promptKeywords } from "@/lib/fanout-analysis";
import { PROMPT_DETAIL_TABS, type PromptDetailTab } from "@/lib/prompt-detail-tabs";
import { pageHead } from "@/lib/route-head";
import type { SentimentFilterCounts } from "@/lib/sentiment";
import { skeletonRows } from "@/lib/skeleton-rows";
import { getPromptMetadataFn } from "@/server/prompts";

type PromptMetadata = {
	id: string;
	brandId: string;
	value: string;
	enabled: boolean;
	tags: string[];
	systemTags: string[];
	nextRunAt?: string | null;
	market: Market;
	variants: PromptVariant[];
};

type PromptRunsData = ReturnType<typeof usePromptRunsOnly>["data"];
type PromptRun = NonNullable<PromptRunsData>["runs"][number];

const RUNS_PER_PAGE = 15;

function runsPage(data: PromptRunsData) {
	const total = Number(data?.total ?? 0);
	return { runs: data?.runs ?? [], total, totalPages: Math.ceil(total / RUNS_PER_PAGE) || 1 };
}

const TABS: { key: PromptDetailTab; label: string }[] = [
	{ key: "mentions", label: "Mentions" },
	{ key: "web-queries", label: "Web Queries" },
	{ key: "citations", label: "Citations" },
	{ key: "responses", label: "LLM Responses" },
];

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/prompts/$promptId")({
	staticData: { crumb: "Prompt History" },
	// `tab` is part of the route's search schema so links can target a specific
	// tab (e.g. View Details → web-queries). Absent means the default tab.
	validateSearch: (
		search: Record<string, unknown>,
	): { tab?: PromptDetailTab; variants?: string } & SentimentSearch => ({
		tab: PROMPT_DETAIL_TABS.includes(search.tab as PromptDetailTab) ? (search.tab as PromptDetailTab) : undefined,
		// Absent means every variant.
		variants: typeof search.variants === "string" && search.variants ? search.variants : undefined,
		...validateSentimentSearch(search),
	}),
	head: pageHead({ title: "Prompt Details", description: "Detailed analysis of a tracked prompt's performance." }),
	component: PromptHistoryPage,
});

function usePromptMetadata(brandId: string, promptId: string) {
	const [promptMeta, setPromptMeta] = useState<PromptMetadata | null>(null);
	const [isMetaLoading, setIsMetaLoading] = useState(true);

	useEffect(() => {
		if (!brandId || !promptId) return;
		setIsMetaLoading(true);
		getPromptMetadataFn({ data: { brandId, promptId } })
			.then((data) => {
				if (data) setPromptMeta(data);
			})
			.catch(console.error)
			.finally(() => setIsMetaLoading(false));
	}, [brandId, promptId]);

	return { promptMeta, isMetaLoading };
}

function PromptHeader({
	promptMeta,
	isMetaLoading,
	title,
	selectedVariants,
	onVariantsChange,
	onLookbackChange,
}: {
	promptMeta: PromptMetadata | null;
	isMetaLoading: boolean;
	title: string;
	selectedVariants: readonly string[];
	onVariantsChange: (selected: string[]) => void;
	onLookbackChange: () => void;
}) {
	const brandParams = useBrandParams();
	const systemTags = promptMeta?.systemTags || [];
	const userTags = promptMeta?.tags || [];
	const hasTags = systemTags.length > 0 || userTags.length > 0;

	return (
		<div className="pb-6 space-y-3">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
				<div className="flex-1 min-w-0">
					{isMetaLoading ? (
						<Skeleton className="h-8 w-[28rem] max-w-full" />
					) : (
						<h1 className="text-2xl font-semibold tracking-tight leading-tight break-words">{title}</h1>
					)}
				</div>
				<div className="flex shrink-0 flex-wrap items-center gap-1.5">
					{promptMeta && (
						<PromptVariantsMenu
							variants={promptMeta.variants}
							selected={selectedVariants}
							onChange={onVariantsChange}
						/>
					)}
					<LookbackSelector onLookbackChange={onLookbackChange} />
				</div>
			</div>

			{isMetaLoading ? (
				<div className="flex items-center gap-3">
					<Skeleton className="h-5 w-14" />
					<Skeleton className="h-5 w-40" />
				</div>
			) : (
				<div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
					{promptMeta?.enabled ? (
						<span className="inline-flex items-center gap-1.5 text-green-700">
							<span className="relative flex h-2 w-2">
								<span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
								<span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
							</span>
							Active
						</span>
					) : (
						<span className="text-muted-foreground">Disabled</span>
					)}

					{promptMeta?.nextRunAt && (
						<>
							<span className="text-border">|</span>
							<span className="text-muted-foreground">
								Next run:{" "}
								<span className="text-foreground tabular-nums">
									{new Date(promptMeta.nextRunAt).toLocaleString(undefined, {
										month: "short",
										day: "numeric",
										hour: "numeric",
										minute: "2-digit",
									})}
								</span>
							</span>
						</>
					)}

					{hasTags && <span className="text-border">|</span>}

					{hasTags && (
						<div className="flex items-center gap-1.5">
							<span className="text-muted-foreground">Tags:</span>
							{systemTags.map((tag) => (
								<Badge key={`sys-${tag}`} variant="secondary" className="text-xs capitalize font-normal">
									{tag}
								</Badge>
							))}
							{userTags.map((tag) => (
								<Badge key={`usr-${tag}`} variant="outline" className="text-xs capitalize font-normal">
									{tag}
								</Badge>
							))}
						</div>
					)}

					<span className="text-border">|</span>

					<Link
						to="/app/org/$org/brand/$brand/settings/prompts"
						params={brandParams}
						className="text-muted-foreground hover:text-foreground transition-colors underline underline-offset-2 decoration-muted-foreground/40 hover:decoration-foreground/40"
					>
						Edit prompts
					</Link>
				</div>
			)}
		</div>
	);
}

/** Which of the prompt's variants the page covers: the ones named in the URL, or all of them. */
function useVariantSelection(promptMeta: PromptMetadata | null, onChange: () => void) {
	const navigate = Route.useNavigate();
	const variantsParam = Route.useSearch({ select: (s) => s.variants });
	const group = promptMeta?.variants;
	const selectedVariants = useMemo(() => {
		const all = (group ?? []).map((variant) => variant.id);
		const picked = splitTags(variantsParam);
		const chosen = all.filter((id) => picked.includes(id));
		return chosen.length > 0 ? chosen : all;
	}, [group, variantsParam]);
	const isSubset = group !== undefined && selectedVariants.length < group.length;
	const only = selectedVariants.length === 1 ? group?.find((variant) => variant.id === selectedVariants[0]) : undefined;

	const setSelectedVariants = (next: string[]) => {
		onChange();
		navigate({
			search: (prev) => ({ ...prev, variants: next.length === group?.length ? undefined : joinTags(next) }),
			replace: true,
			resetScroll: false,
		});
	};
	const promptOf = (id: string) => group?.find((variant) => variant.id === id)?.value;

	return {
		selectedVariants,
		variantsFilter: isSubset ? selectedVariants : undefined,
		title: (only ?? group?.[0] ?? promptMeta)?.value ?? "",
		setSelectedVariants,
		/** The wording a run answered, when the page mixes more than one. */
		promptOf: selectedVariants.length > 1 ? promptOf : undefined,
	};
}

function PromptHistoryPage() {
	const { promptId } = Route.useParams();
	const brandId = useBrandId();

	const lookback = useLookbackPeriod();

	const activeTab = Route.useSearch({ select: (s) => s.tab ?? "mentions" });
	const navigate = Route.useNavigate();
	const setActiveTab = useCallback(
		(tab: PromptDetailTab) =>
			navigate({
				search: (prev) => ({ ...prev, tab: tab === "mentions" ? undefined : tab }),
				replace: true,
				resetScroll: false,
			}),
		[navigate],
	);
	const [visitedTabs, setVisitedTabs] = useState<Set<PromptDetailTab>>(() => new Set([activeTab]));
	const [currentPage, setCurrentPage] = useState(1);
	const sentimentSearch = useSentimentSearch(() => setCurrentPage(1));
	const { promptMeta, isMetaLoading } = usePromptMetadata(brandId, promptId);

	const { data: brand } = useBrand(brandId);
	const { domainFor } = useSiteIcons(brandId);

	const { selectedVariants, variantsFilter, title, setSelectedVariants, promptOf } = useVariantSelection(
		promptMeta,
		() => setCurrentPage(1),
	);

	// Web Queries fetches its own data (useQueryFanout) — stats only back Mentions/Citations.
	const shouldFetchStats = visitedTabs.has("mentions") || visitedTabs.has("citations");
	const {
		data: promptStats,
		isLoading: isStatsLoading,
		error: statsError,
	} = usePromptStats(shouldFetchStats ? promptId : "", { lookback, variants: variantsFilter });
	const aggregations = promptStats?.aggregations;

	const shouldFetchRuns = visitedTabs.has("responses");
	const {
		data: runsData,
		isLoading: isRunsLoading,
		error: runsError,
	} = usePromptRunsOnly(shouldFetchRuns ? promptId : "", {
		page: currentPage,
		limit: RUNS_PER_PAGE,
		lookback,
		sentiment: sentimentSearch.sentiment,
		sort: sentimentSearch.sort,
		variants: variantsFilter,
	});

	const { runs, total: totalRunCount, totalPages } = runsPage(runsData);

	const handleTabChange = useCallback(
		(tab: PromptDetailTab) => {
			setActiveTab(tab);
			setVisitedTabs((prev) => {
				if (prev.has(tab)) return prev;
				return new Set([...prev, tab]);
			});
		},
		[setActiveTab],
	);

	const handleLookbackChange = useCallback(() => {
		setCurrentPage(1);
	}, []);

	const handlePageChange = (newPage: number) => {
		if (newPage >= 1 && newPage <= totalPages) {
			setCurrentPage(newPage);
		}
	};

	const mentionStats = aggregations?.mentionStats || [];
	const citationStats = aggregations?.citationStats;

	if (statsError || runsError) {
		return (
			<div className="space-y-6">
				<div className="flex justify-between items-start">
					<h1 className="text-3xl font-bold">Prompt Details</h1>
					<LookbackSelector onLookbackChange={handleLookbackChange} />
				</div>
				<Card>
					<CardContent className="pt-6">
						<div className="text-red-600 text-sm bg-red-50 p-3 rounded-md">
							Failed to load prompt data. Please try again.
						</div>
					</CardContent>
				</Card>
			</div>
		);
	}

	if (!isMetaLoading && !promptMeta) {
		return (
			<div className="space-y-6">
				<h1 className="text-3xl font-bold">Prompt Details</h1>
				<Card>
					<CardContent className="pt-6">
						<div className="text-muted-foreground">No prompt data found.</div>
					</CardContent>
				</Card>
			</div>
		);
	}

	return (
		<div className="space-y-0">
			<PromptHeader
				promptMeta={promptMeta}
				isMetaLoading={isMetaLoading}
				title={title}
				selectedVariants={selectedVariants}
				onVariantsChange={setSelectedVariants}
				onLookbackChange={handleLookbackChange}
			/>

			<div className="border-b border-border">
				<div className="flex items-end justify-between">
					<nav className="-mb-px flex gap-6" aria-label="Tabs">
						{TABS.map(({ key, label }) => (
							<button
								key={key}
								type="button"
								onClick={() => handleTabChange(key)}
								className={`cursor-pointer whitespace-nowrap pb-3 text-sm font-medium transition-colors border-b-2 ${
									activeTab === key
										? "border-foreground text-foreground"
										: "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
								}`}
							>
								{label}
							</button>
						))}
					</nav>
					{aggregations?.totalRuns != null && (
						<span className="pb-3 text-xs text-muted-foreground tabular-nums">
							{aggregations.totalRuns.toLocaleString()} runs in period
						</span>
					)}
				</div>
			</div>

			<div className="pt-6 space-y-6">
				{activeTab === "mentions" && (
					<MentionsTab
						isLoading={isStatsLoading}
						mentionStats={mentionStats}
						totalRuns={aggregations?.totalRuns || 0}
						brandName={brand?.name}
						domainFor={domainFor}
					/>
				)}

				{activeTab === "web-queries" &&
					(promptMeta ? (
						<WebQueriesTab brandId={brandId} promptIds={selectedVariants} promptValue={title} lookback={lookback} />
					) : (
						<TabLoadingSkeleton lines={6} />
					))}

				{activeTab === "citations" && (
					<CitationsTab
						isLoading={isStatsLoading}
						citationStats={citationStats}
						brandId={brandId}
						brandName={brand?.name}
					/>
				)}

				{activeTab === "responses" && (
					<ResponsesTab
						runs={runs}
						totalRuns={totalRunCount}
						sentimentFilterCounts={runsData?.sentimentFilterCounts}
						sentimentSearch={sentimentSearch}
						isLoading={isRunsLoading}
						currentPage={currentPage}
						onPageChange={handlePageChange}
						brandName={brand?.name}
						domainFor={domainFor}
						promptOf={promptOf}
					/>
				)}
			</div>
		</div>
	);
}

function TabLoadingSkeleton({ lines = 3 }: { lines?: number }) {
	return (
		<Card>
			<CardHeader>
				<Skeleton className="h-5 w-32 mb-2" />
				<Skeleton className="h-4 w-80" />
			</CardHeader>
			<Separator />
			<CardContent className="space-y-4 pt-6">
				{skeletonRows(lines).map((row) => (
					<Skeleton key={row} className="h-8 w-full" />
				))}
			</CardContent>
		</Card>
	);
}

function MentionsTab({
	isLoading,
	mentionStats,
	totalRuns,
	brandName,
	domainFor,
}: {
	isLoading: boolean;
	mentionStats: { name: string; count: number }[];
	totalRuns: number;
	brandName?: string;
	domainFor: (name: string) => string | undefined;
}) {
	const brandParams = useBrandParams();

	if (isLoading) return <TabLoadingSkeleton lines={5} />;

	if (mentionStats.length === 0) {
		return (
			<div className="py-12 text-center text-muted-foreground text-sm">
				No mention data available for this time period.
			</div>
		);
	}

	const brandMentionPct = Math.round(
		((mentionStats.find((s) => s.name === brandName)?.count || 0) / (totalRuns || 1)) * 100,
	);

	return (
		<Card className="gap-4">
			<CardHeader>
				<CardTitle className="flex items-center gap-1.5 text-base">
					Mentions
					<Tooltip>
						<TooltipTrigger render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />} />
						<TooltipContent className="max-w-xs text-sm font-normal">
							<p>
								Only competitors from your{" "}
								<Link to="/app/org/$org/brand/$brand/settings/competitors" params={brandParams} className="underline">
									tracked competitors list
								</Link>{" "}
								are shown here.
							</p>
							<p className="mt-2">If a competitor isn&apos;t showing up, add them to your list.</p>
						</TooltipContent>
					</Tooltip>
				</CardTitle>
				<CardDescription>
					{brandName} was mentioned in <strong>{brandMentionPct}%</strong> of prompt evaluations (
					{totalRuns.toLocaleString()} total runs).
				</CardDescription>
			</CardHeader>
			<Separator />
			<CardContent>
				<ProgressBarChart
					items={mentionStats.map((stat) => ({
						label: stat.name,
						count: stat.count,
						icon: <SiteIcon domain={domainFor(stat.name)} size="md" />,
					}))}
					defaultColor="#3b82f6"
					customTotal={totalRuns || 1}
					highlightLabel={brandName}
				/>
			</CardContent>
		</Card>
	);
}

function WebQueriesTab({
	brandId,
	promptIds,
	promptValue,
	lookback,
}: {
	brandId: string;
	promptIds: string[];
	promptValue: string;
	lookback: ReturnType<typeof useLookbackPeriod>;
}) {
	// Same pipeline as the Query Fan-Out page, scoped to these prompts — echo and
	// "unavailable" sentinels filtered, and (unlike the brand-wide page) every
	// variation returned.
	const { data, isLoading, error } = useQueryFanout(brandId, { lookback, promptIds });

	// query → per-model counts, for the inline "2× ChatGPT" breakdown. byModel
	// lists are uncapped in single-prompt mode, so every variation resolves.
	const modelCounts = useMemo(() => {
		const map = new Map<string, VariationModelCount[]>();
		for (const m of data?.byModel ?? []) {
			for (const q of m.topQueries) {
				const entry = map.get(q.query);
				if (entry) entry.push({ model: m.model, count: q.count });
				else map.set(q.query, [{ model: m.model, count: q.count }]);
			}
		}
		for (const counts of map.values()) counts.sort((a, b) => b.count - a.count);
		return map;
	}, [data]);

	if (isLoading && !data) return <TabLoadingSkeleton lines={6} />;
	if (error && !data) {
		return (
			<div className="py-12 text-center text-muted-foreground text-sm">
				Couldn't load web queries right now. Reload the page to try again.
			</div>
		);
	}
	if (!data || data.totalQueries === 0) {
		return (
			<div className="py-12 text-center text-muted-foreground text-sm">
				No web query data available for this time period.
			</div>
		);
	}

	return (
		<Tabs defaultValue="fanout" className="gap-4">
			<TabsList>
				<TabsTrigger value="fanout">Prompt Fan-Out</TabsTrigger>
				<TabsTrigger value="words">Query Words</TabsTrigger>
			</TabsList>
			<TabsContent value="fanout">
				<Card>
					<CardHeader>
						<CardTitle className="flex items-center gap-1.5 text-base">
							Prompt Fan-Out
							<InfoTip>
								Every distinct search engines ran while answering this prompt, with how many runs each engine issued it.
								Your prompt's keywords are bolded.
							</InfoTip>
						</CardTitle>
						<CardDescription>{data.uniqueQueries.toLocaleString()} distinct searches.</CardDescription>
					</CardHeader>
					<Separator />
					<CardContent>
						<div className="mb-3 space-y-1 empty:hidden">
							<UnknownQueriesNote byModel={data.byModel} />
						</div>
						<VariationsList
							variations={data.topQueries}
							keywords={promptKeywords(promptValue)}
							totalUnique={data.uniqueQueries}
							modelCounts={modelCounts}
						/>
					</CardContent>
				</Card>
			</TabsContent>
			<TabsContent value="words">
				<QueryWordsSection terms={data.terms} wordChanges={data.wordChanges} />
			</TabsContent>
		</Tabs>
	);
}

function CitationsTab({
	isLoading,
	citationStats,
	brandId,
	brandName,
}: {
	isLoading: boolean;
	citationStats: CitationData | undefined;
	brandId: string;
	brandName?: string;
}) {
	if (isLoading) return <TabLoadingSkeleton lines={6} />;

	if (!citationStats || citationStats.totalCitations === 0) {
		return (
			<div className="py-12 text-center text-muted-foreground text-sm">
				No citation data available for this time period.
			</div>
		);
	}

	return (
		<CitationsDisplay
			citationData={citationStats}
			brandId={brandId}
			brandName={brandName}
			showStats={true}
			maxDomains={10}
			maxUrls={50}
		/>
	);
}

function ResponsesTab({
	runs,
	totalRuns,
	sentimentFilterCounts,
	sentimentSearch,
	isLoading,
	currentPage,
	onPageChange,
	brandName,
	domainFor,
	promptOf,
}: {
	runs: PromptRun[];
	totalRuns: number;
	sentimentFilterCounts?: SentimentFilterCounts;
	sentimentSearch: ReturnType<typeof useSentimentSearch>;
	isLoading: boolean;
	currentPage: number;
	onPageChange: (page: number) => void;
	brandName?: string;
	domainFor: (name: string) => string | undefined;
	/** The wording a run answered, given when the list mixes variants. */
	promptOf?: (promptId: string) => string | undefined;
}) {
	if (isLoading && runs.length === 0 && !sentimentFilterCounts) return <ResponseCardSkeletons count={3} />;

	if (!sentimentFilterCounts || sentimentFilterCounts.all === 0) {
		return (
			<div className="py-12 text-center text-muted-foreground text-sm">No prompt runs found for this time period.</div>
		);
	}

	return (
		<div className="space-y-4">
			<h3 className="text-base font-medium">Individual Prompt Runs</h3>

			<SentimentFilterCard
				counts={sentimentFilterCounts}
				value={sentimentSearch.sentiment}
				onChange={sentimentSearch.setSentiment}
				sort={sentimentSearch.sort}
				onSortChange={sentimentSearch.setSort}
			/>

			{runs.length === 0 && (
				<div className="py-12 text-center text-muted-foreground text-sm">No runs match this filter.</div>
			)}

			{runs.map((run) => (
				<ResponseCard
					key={run.id}
					run={run}
					text={run.textContent}
					prompt={promptOf?.(run.promptId)}
					brandName={brandName}
					domainFor={domainFor}
				/>
			))}

			<ListPagination
				page={currentPage - 1}
				pageSize={RUNS_PER_PAGE}
				totalItems={totalRuns}
				onPageChange={(p) => onPageChange(p + 1)}
			/>
		</div>
	);
}
