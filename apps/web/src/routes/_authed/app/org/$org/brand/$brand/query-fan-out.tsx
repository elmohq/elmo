import { IconChevronDown, IconChevronRight, IconSearch } from "@tabler/icons-react";
import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Input } from "@workspace/ui/components/input";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import { TooltipProvider } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { useMemo, useState } from "react";
import { BrandPromptLink } from "@/components/brand-prompt-link";
import { FanoutEngineStatusCard, fanoutByModel } from "@/components/fanout-engine-status";
import { InfoTip, QueryWordsSection, VariationLine } from "@/components/fanout-sections";
import { ALL_MODELS_VALUE, FilterBar } from "@/components/filter-bar";
import { HistoryButton } from "@/components/history-button";
import { FilterSection, PageHeader } from "@/components/page-header";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrand } from "@/hooks/use-brands";
import { useListFilters } from "@/hooks/use-list-filters";
import { usePromptsSummary } from "@/hooks/use-prompts-summary";
import { useQueryFanout } from "@/hooks/use-query-fanout";
import { type PromptFanoutStat, promptKeywords, type TopQueryStat } from "@/lib/fanout-analysis";
import { pageHead } from "@/lib/route-head";
import { getModelDisplayName } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";

/** The active tab lives in `?tab=` so each tab is directly linkable. */
const FANOUT_TABS = ["fanout", "top-queries", "words"] as const;
type FanoutTab = (typeof FANOUT_TABS)[number];

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/query-fan-out")({
	staticData: { crumb: m.common_query_fan_out },
	validateSearch: (search: Record<string, unknown>): { tab?: FanoutTab } => ({
		tab: FANOUT_TABS.includes(search.tab as FanoutTab) ? (search.tab as FanoutTab) : undefined,
	}),
	head: pageHead({
		description: m.query_fan_out_see_the_web_searches_ai_engines,
	}),
	component: QueryFanoutPage,
});

function QueryFanoutPage() {
	const brandId = useBrandId();
	const { model, lookback, tags, countries, languages } = useListFilters();
	const tab = Route.useSearch({ select: (s) => s.tab ?? "fanout" });
	const navigate = Route.useNavigate();
	const setTab = (next: FanoutTab) =>
		navigate({
			search: (prev) => ({ ...prev, tab: next === "fanout" ? undefined : next }),
			replace: true,
			resetScroll: false,
		});

	const { data: brand } = useBrand(brandId);
	const trackedTargets = brand?.trackedTargets ?? [];
	const modelParam = model === ALL_MODELS_VALUE ? undefined : model;

	const { data: promptsSummary } = usePromptsSummary(brandId, { lookback, model: modelParam });
	const availableTags = promptsSummary?.availableTags ?? [];

	const { data, isLoading, error } = useQueryFanout(brandId, {
		lookback,
		tags,
		countries,
		languages,
		model: modelParam,
	});

	const infoContent = <p>{m.query_fan_out_when_an_ai_engine_with_web()}</p>;

	let content: React.ReactNode;
	if (isLoading && !data) {
		content = <LoadingState />;
	} else if (error && !data) {
		content = <EmptyState message={m.query_fan_out_couldnt_load_query_fan_out_right()} />;
	} else if (!data || data.totalRuns === 0) {
		// totalRuns counts only web-search-enabled runs — a brand whose models all
		// run without web search lands here even with plenty of runs.
		content = (
			<TooltipProvider delay={150}>
				<div className="space-y-6">
					<FanoutEngineStatusCard targets={trackedTargets} model={modelParam} />
					<EmptyState message={m.query_fan_out_no_runs_with_web_search_enabled()} />
				</div>
			</TooltipProvider>
		);
	} else if (data.totalQueries === 0) {
		// Runs happened but none exposed fan-out — still show the KPIs (run counts)
		// above the explanation rather than hiding everything.
		content = (
			<TooltipProvider delay={150}>
				<div className="space-y-6">
					<StatRow data={data} />
					<FanoutEngineStatusCard targets={trackedTargets} model={modelParam} />
					<EmptyState message={m.query_fan_out_no_web_queries_in_this_period()} />
				</div>
			</TooltipProvider>
		);
	} else {
		content = (
			<TooltipProvider delay={150}>
				<div className="space-y-6">
					<StatRow data={data} />
					{fanoutByModel(trackedTargets).some((e) => e.support.status !== "supported") && (
						<FanoutEngineStatusCard targets={trackedTargets} model={modelParam} />
					)}
					<Tabs value={tab} onValueChange={(v) => setTab(v as FanoutTab)} className="gap-4">
						<TabsList className="max-w-full">
							<TabsTrigger value="fanout" className="max-[380px]:text-xs">
								{m.common_prompt_fan_out()}
							</TabsTrigger>
							<TabsTrigger value="top-queries" className="max-[380px]:text-xs">
								{m.query_fan_out_top_queries()}
							</TabsTrigger>
							<TabsTrigger value="words" className="max-[380px]:text-xs">
								{m.common_query_words()}
							</TabsTrigger>
						</TabsList>
						<TabsContent value="fanout">
							<Prompts prompts={data.byPrompt} />
						</TabsContent>
						<TabsContent value="top-queries">
							<TopQueries data={data} />
						</TabsContent>
						<TabsContent value="words">
							<QueryWordsSection terms={data.terms} wordChanges={data.wordChanges} />
						</TabsContent>
					</Tabs>
				</div>
			</TooltipProvider>
		);
	}

	return (
		<PageHeader
			title={m.common_query_fan_out()}
			subtitle={m.query_fan_out_the_web_searches_ai_engines_run()}
			infoContent={infoContent}
		>
			<FilterSection>
				<FilterBar availableTags={availableTags} trackedTargets={trackedTargets} showSearch={false} showModelSelector />
			</FilterSection>
			{content}
		</PageHeader>
	);
}

type FanoutData = NonNullable<ReturnType<typeof useQueryFanout>["data"]>;

function StatCard({ label, value, tip }: { label: string; value: React.ReactNode; tip: React.ReactNode }) {
	return (
		<Card className="py-4">
			<CardContent className="max-sm:px-4">
				<div className="text-muted-foreground flex items-center gap-1 text-xs sm:text-sm">
					{label}
					<InfoTip>{tip}</InfoTip>
				</div>
				<div className="mt-1.5 text-2xl font-bold tabular-nums sm:text-3xl">{value}</div>
			</CardContent>
		</Card>
	);
}

function RunsTooltip({ breakdown }: { breakdown: FanoutData["byModel"] }) {
	return (
		<>
			<p>{m.query_fan_out_prompt_runs_that_produced_at_least()}</p>
			{breakdown.length > 0 && (
				<div className="border-border/60 mt-2 space-y-0.5 border-t pt-2">
					{breakdown.map((m) => (
						<div key={m.model} className="flex items-center justify-between gap-3">
							<span>{getModelDisplayName(m.model)}</span>
							<span className="tabular-nums">{m.fanoutRuns.toLocaleString(getLocale())}</span>
						</div>
					))}
				</div>
			)}
		</>
	);
}

function UnknownRunsTooltip({ byModel }: { byModel: FanoutData["byModel"] }) {
	const rows = byModel
		.map((m) => ({ model: m.model, unknown: m.runs - m.fanoutRuns }))
		.filter((m) => m.unknown > 0)
		.sort((a, b) => b.unknown - a.unknown);
	return (
		<>
			<p>{m.query_fan_out_search_enabled_runs_without_known_queries()}</p>
			{rows.length > 0 && (
				<div className="border-border/60 mt-2 space-y-0.5 border-t pt-2">
					{rows.map((m) => (
						<div key={m.model} className="flex items-center justify-between gap-3">
							<span>{getModelDisplayName(m.model)}</span>
							<span className="tabular-nums">{m.unknown.toLocaleString(getLocale())}</span>
						</div>
					))}
				</div>
			)}
		</>
	);
}

function StatRow({ data }: { data: FanoutData }) {
	// Only models that actually produced fan-out — the tooltip describes runs that
	// "produced at least one web search", so engines that ran but exposed none (e.g.
	// OpenRouter) are left off rather than listed as 0.
	const breakdown = data.byModel.filter((m) => m.fanoutRuns > 0).sort((a, b) => b.fanoutRuns - a.fanoutRuns);
	return (
		<div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
			<StatCard
				label={m.query_fan_out_search_prompt_runs()}
				value={data.totalRuns.toLocaleString(getLocale())}
				tip={m.query_fan_out_how_many_times_your_prompts_were()}
			/>
			<StatCard
				label={m.query_fan_out_prompt_runs_w_unknown_queries()}
				value={(data.totalRuns - data.fanoutRuns).toLocaleString(getLocale())}
				tip={<UnknownRunsTooltip byModel={data.byModel} />}
			/>
			<StatCard
				label={m.query_fan_out_prompt_runs_w_known_queries()}
				value={data.fanoutRuns.toLocaleString(getLocale())}
				tip={<RunsTooltip breakdown={breakdown} />}
			/>
			<StatCard
				label={m.query_fan_out_average_fan_out()}
				value={data.avgQueriesPerFanoutRun.toLocaleString(getLocale())}
				tip={m.query_fan_out_average_queries_per_run_that_had()}
			/>
		</div>
	);
}

function LoadingState() {
	return (
		<div className="space-y-6">
			<div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
				{["a", "b", "c", "d"].map((k) => (
					<Card key={k} className="py-4">
						<CardContent className="space-y-2">
							<Skeleton className="h-4 w-28" />
							<Skeleton className="h-8 w-16" />
						</CardContent>
					</Card>
				))}
			</div>
			<Card>
				<CardHeader>
					<Skeleton className="h-6 w-48" />
				</CardHeader>
				<CardContent className="space-y-4">
					<Skeleton className="h-4 w-3/4" />
					<Skeleton className="h-4 w-2/3" />
					<Skeleton className="h-4 w-1/2" />
				</CardContent>
			</Card>
		</div>
	);
}

function EmptyState({ message }: { message: string }) {
	return (
		<Card>
			<CardContent className="py-8">
				<div className="text-muted-foreground text-center">{message}</div>
			</CardContent>
		</Card>
	);
}

type SortKey = "queries" | "avg";

function SortHead<K extends string>({
	k,
	label,
	sort,
	setSort,
}: {
	k: K;
	label: string;
	sort: K;
	setSort: (k: K) => void;
}) {
	return (
		<button
			type="button"
			onClick={() => setSort(k)}
			className={cn(
				"hover:text-foreground cursor-pointer uppercase tracking-wide",
				sort === k ? "text-foreground" : "",
			)}
		>
			{label}
		</button>
	);
}

// Phones drop the per-run average so the prompt itself stays readable.
const GRID = "grid grid-cols-[1.25rem_1fr_3.5rem] items-center gap-2 sm:grid-cols-[1.25rem_1fr_4.5rem_7rem] sm:gap-3";

function Prompts({ prompts }: { prompts: PromptFanoutStat[] }) {
	const [expanded, setExpanded] = useState<Set<string>>(
		() => new Set(prompts.length === 1 ? [prompts[0].promptId] : []),
	);
	const [sort, setSort] = useState<SortKey>("queries");
	const [search, setSearch] = useState("");

	const rows = useMemo(() => {
		const s = search.trim().toLowerCase();
		const list = s ? prompts.filter((p) => p.promptValue.toLowerCase().includes(s)) : prompts;
		return [...list].sort((a, b) =>
			sort === "avg"
				? b.avgQueriesPerFanoutRun - a.avgQueriesPerFanoutRun || b.totalQueries - a.totalQueries
				: b.totalQueries - a.totalQueries,
		);
	}, [prompts, search, sort]);

	const toggle = (id: string) =>
		setExpanded((prev) => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});

	return (
		<Card className="gap-4">
			<CardHeader>
				<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
					<div>
						<CardTitle className="flex items-center gap-1.5 text-base">
							{m.common_prompts()}
							<InfoTip>{m.query_fan_out_each_prompts_fan_out_how_many()}</InfoTip>
						</CardTitle>
						<CardDescription>{m.query_fan_out_the_web_searches_each_prompt_triggers()}</CardDescription>
					</div>
					<div className="relative w-full shrink-0 sm:w-64">
						<IconSearch className="text-muted-foreground pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2" />
						<Input
							value={search}
							onChange={(e) => setSearch(e.target.value)}
							placeholder={m.common_search_prompts()}
							className="h-8 pl-8 text-sm"
						/>
					</div>
				</div>
			</CardHeader>
			<CardContent>
				<div className={cn(GRID, "text-muted-foreground/80 border-b py-2 text-[11px] font-medium")}>
					<span />
					<span className="uppercase tracking-wide">{m.common_prompt()}</span>
					<span className="text-right">
						<SortHead k="queries" label={m.query_fan_out_queries()} sort={sort} setSort={setSort} />
					</span>
					<span className="text-right max-sm:hidden">
						<SortHead k="avg" label={m.query_fan_out_avg_prompt_run()} sort={sort} setSort={setSort} />
					</span>
				</div>
				<div className="divide-border divide-y">
					{rows.map((p) => {
						const isOpen = expanded.has(p.promptId);
						const keywords = isOpen ? promptKeywords(p.promptValue) : null;
						return (
							<div key={p.promptId} className="py-1">
								<button
									type="button"
									onClick={() => toggle(p.promptId)}
									className={cn(GRID, "hover:bg-muted/50 w-full cursor-pointer rounded-sm py-2 text-left")}
									aria-expanded={isOpen}
								>
									<span className="text-muted-foreground">
										{isOpen ? <IconChevronDown className="size-4" /> : <IconChevronRight className="size-4" />}
									</span>
									<span className="min-w-0">
										<span className="line-clamp-2 text-sm font-medium sm:block sm:truncate" title={p.promptValue}>
											{p.promptValue || m.common_untitled_prompt()}
										</span>
										<span className="text-muted-foreground text-xs">
											{m.query_fan_out_variations({ uniqueQueries: p.uniqueQueries.toLocaleString(getLocale()) })}
										</span>
									</span>
									<span className="text-right text-sm tabular-nums">{p.totalQueries.toLocaleString(getLocale())}</span>
									<span className="text-right text-sm tabular-nums max-sm:hidden">
										{p.avgQueriesPerFanoutRun.toLocaleString(getLocale())}
									</span>
								</button>
								{isOpen && keywords && (
									<div className="border-border mb-3 ml-8 mr-2 space-y-2 border-l pl-4">
										{p.variations.map((v) => (
											<VariationLine key={v.query} variation={v} keywords={keywords} />
										))}
										{p.uniqueQueries > p.variations.length && (
											<div className="text-muted-foreground text-xs">
												{m.query_fan_out_top_of_variations_shown({
													length: p.variations.length,
													uniqueQueries: p.uniqueQueries.toLocaleString(getLocale()),
												})}
											</div>
										)}
										<div className="pt-1">
											<HistoryButton promptId={p.promptId} tab="web-queries" />
										</div>
									</div>
								)}
							</div>
						);
					})}
					{rows.length === 0 && (
						<div className="text-muted-foreground py-6 text-center text-sm">
							{m.query_fan_out_no_prompts_match_your_search()}
						</div>
					)}
				</div>
			</CardContent>
		</Card>
	);
}

type TopSort = "prompts" | "runs";

const TOP_GRID = "grid grid-cols-[1.25rem_1fr_5rem_5.5rem] items-center gap-3";

function TopQueries({ data }: { data: FanoutData }) {
	const [sort, setSort] = useState<TopSort>("prompts");
	const [expanded, setExpanded] = useState<Set<string>>(new Set());

	const rows: TopQueryStat[] = sort === "prompts" ? data.topByPrompts : data.topByRuns;

	const toggle = (query: string) =>
		setExpanded((prev) => {
			const next = new Set(prev);
			if (next.has(query)) next.delete(query);
			else next.add(query);
			return next;
		});

	return (
		<Card className="gap-4">
			<CardHeader>
				<CardTitle className="flex items-center gap-1.5 text-base">
					{m.query_fan_out_top_queries()}
					<InfoTip>{m.query_fan_out_the_searches_with_the_widest_reach()}</InfoTip>
				</CardTitle>
				<CardDescription>{m.query_fan_out_the_searches_that_recur_across_your()}</CardDescription>
			</CardHeader>
			<CardContent>
				<div className={cn(TOP_GRID, "text-muted-foreground/80 border-b py-2 text-[11px] font-medium")}>
					<span />
					<span className="uppercase tracking-wide">{m.common_query()}</span>
					<span className="text-right">
						<SortHead k="prompts" label={m.common_prompts()} sort={sort} setSort={setSort} />
					</span>
					<span className="text-right">
						<SortHead k="runs" label={m.query_fan_out_prompt_runs()} sort={sort} setSort={setSort} />
					</span>
				</div>
				<div className="divide-border divide-y">
					{rows.map((q) => {
						const isOpen = expanded.has(q.query);
						return (
							<div key={q.query} className="py-1">
								<button
									type="button"
									onClick={() => toggle(q.query)}
									className={cn(TOP_GRID, "hover:bg-muted/50 w-full cursor-pointer rounded-sm py-2 text-left")}
									aria-expanded={isOpen}
								>
									<span className="text-muted-foreground">
										{isOpen ? <IconChevronDown className="size-4" /> : <IconChevronRight className="size-4" />}
									</span>
									<span className="min-w-0 truncate text-sm" title={q.query}>
										{q.query}
									</span>
									<span className="text-right text-sm tabular-nums">{q.prompts.toLocaleString(getLocale())}</span>
									<span className="text-right text-sm tabular-nums">{q.runs.toLocaleString(getLocale())}</span>
								</button>
								{isOpen && (
									<div className="border-border mb-3 ml-8 mr-2 space-y-1.5 border-l pl-4">
										{q.promptRefs.map((p) => (
											<div key={p.promptId} className="flex items-baseline justify-between gap-4">
												<BrandPromptLink
													promptId={p.promptId}
													search={{ tab: "web-queries" }}
													className="min-w-0 truncate text-sm hover:underline"
												>
													{p.promptValue || m.common_untitled_prompt()}
												</BrandPromptLink>
												<span
													className="text-muted-foreground shrink-0 text-sm tabular-nums"
													title={m.query_fan_out_runs_of_this_prompt_that_issued()}
												>
													{p.runs.toLocaleString(getLocale())}×
												</span>
											</div>
										))}
									</div>
								)}
							</div>
						);
					})}
					{rows.length === 0 && (
						<div className="text-muted-foreground py-6 text-center text-sm">
							{m.query_fan_out_no_queries_for_this_period()}
						</div>
					)}
				</div>
			</CardContent>
		</Card>
	);
}
