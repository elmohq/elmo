import {
	IconActivity,
	IconAlertTriangle,
	IconArrowRight,
	IconClock,
	IconInfoCircle,
	IconList,
	IconRefresh,
} from "@tabler/icons-react";
import { createFileRoute, Link, useRouteContext } from "@tanstack/react-router";
import { labelForModelFilter } from "@workspace/config/model-filter";
import type { ClientConfig } from "@workspace/config/types";
import type { BrandTrackingState } from "@workspace/lib/brand-state";
import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { type ReactNode, useEffect } from "react";
import { ALL_MODELS_VALUE, FilterBar } from "@/components/filter-bar";
import { CompetitiveLandscape } from "@/components/overview/competitive-landscape";
import { HeadlineCard } from "@/components/overview/headline-card";
import { FilterSection, PageHeader } from "@/components/page-header";
import PromptWizard from "@/components/prompt-wizard";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrand } from "@/hooks/use-brands";
import { useDashboardSummary } from "@/hooks/use-dashboard-summary";
import { useFilterNavigate, useListFilters } from "@/hooks/use-list-filters";
import { usePromptsSummary } from "@/hooks/use-prompts-summary";
import { useBrandParams } from "@/hooks/use-route-params";
import { brandRank, LANDSCAPE_METRICS } from "@/lib/landscape";
import { describeTargetSchedule, type TrackedTarget } from "@/lib/model-filter";
import { setPersonProperties } from "@/lib/posthog";
import { pageHead } from "@/lib/route-head";
import { BRAND_ROUTE_ID } from "@/lib/route-subject";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";
import type { DashboardSummaryResponse } from "@/server/dashboard";

function formatRelativeTime(dateString: string | null): string {
	if (!dateString) return m.never();

	const date = new Date(dateString);
	const now = new Date();
	const diffMs = now.getTime() - date.getTime();
	const diffMins = Math.floor(diffMs / 60000);
	const diffHours = Math.floor(diffMs / 3600000);
	const diffDays = Math.floor(diffMs / 86400000);

	if (diffMins < 1) return m.just_now();
	if (diffMins < 60) return m.count_m_ago({ count: diffMins });
	if (diffHours < 24) return m.count_h_ago({ count: diffHours });
	if (diffDays < 7) return m.count_d_ago({ count: diffDays });

	return date.toLocaleDateString(getLocale(), { month: "short", day: "numeric" });
}

function formatRunFrequency(hours: number): string {
	const weeks = Math.floor(hours / (7 * 24));
	const days = Math.floor((hours % (7 * 24)) / 24);
	const remainingHours = hours % 24;

	const parts: string[] = [];
	if (weeks > 0) parts.push(m.count_w({ count: weeks }));
	if (days > 0) parts.push(m.count_d({ count: days }));
	if (remainingHours > 0) parts.push(m.count_h({ count: remainingHours }));

	return m.value({ value: parts.length > 0 ? parts.join(" ") : m.count_h({ count: 1 }) });
}

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/")({
	staticData: { crumb: m.overview },
	head: pageHead({ description: m.how_ai_answers_talk }),
	component: DashboardPage,
});

function StatWithTooltip({
	icon: Icon,
	label,
	value,
	tooltip,
}: {
	icon: typeof IconList;
	label: string;
	value: string | number;
	tooltip: ReactNode;
}) {
	return (
		<Tooltip>
			<TooltipTrigger render={<div className="flex items-center gap-2 cursor-help" />}>
				<Icon className="h-4 w-4 flex-shrink-0" />
				<span>
					<span className="font-semibold text-foreground">{value}</span> {label}
				</span>
				<IconInfoCircle className="h-3.5 w-3.5 opacity-50" />
			</TooltipTrigger>
			<TooltipContent className="max-w-xs text-sm">{tooltip}</TooltipContent>
		</Tooltip>
	);
}

const STAT_PLACEHOLDERS = [
	{
		get label() {
			return m.prompts_tracked();
		},
		icon: IconList,
	},
	{
		get label() {
			return m.evaluations();
		},
		icon: IconActivity,
	},
	{
		get label() {
			return m.run_frequency();
		},
		icon: IconClock,
	},
	{
		get label() {
			return m.last_updated();
		},
		icon: IconRefresh,
	},
];

function TrackingStats({
	loading,
	totalPrompts,
	totalRuns,
	lastUpdatedAt,
	delayHours,
	trackedTargets,
}: {
	loading: boolean;
	totalPrompts: number;
	totalRuns: number;
	lastUpdatedAt: string | null;
	delayHours: number;
	trackedTargets: TrackedTarget[];
}) {
	if (loading) {
		return (
			<div className="flex flex-wrap justify-center items-center gap-x-8 gap-y-3 text-sm text-muted-foreground">
				{STAT_PLACEHOLDERS.map(({ label, icon: Icon }) => (
					<div key={label} className="flex items-center gap-2">
						<Icon className="h-4 w-4 flex-shrink-0" />
						<Skeleton className="h-4 w-28" />
					</div>
				))}
			</div>
		);
	}

	return (
		<div className="flex flex-wrap justify-center items-center gap-x-8 gap-y-3 text-sm text-muted-foreground">
			<StatWithTooltip
				icon={IconList}
				label={m.prompts_tracked()}
				value={totalPrompts.toLocaleString(getLocale())}
				tooltip={
					trackedTargets.length > 0 ? (
						<>
							<p>{m.prompts_monitored_evaluated_on()}</p>
							<ul className="mt-1 space-y-0.5">
								{trackedTargets.map((target) => (
									<li key={target.value}>{labelForModelFilter(target.value)}</li>
								))}
							</ul>
						</>
					) : (
						m.prompts_monitored_no_platforms()
					)
				}
			/>
			<StatWithTooltip
				icon={IconActivity}
				label={m.evaluations()}
				value={totalRuns.toLocaleString(getLocale())}
				tooltip={m.total_number_of_times()}
			/>
			<StatWithTooltip
				icon={IconClock}
				label={m.run_frequency()}
				value={formatRunFrequency(delayHours)}
				tooltip={
					trackedTargets.length > 0 ? (
						<>
							{/* One rate for the brand is a summary, not the truth: a
							    grounded call samples far less often than a scraped one,
							    and self-hosted repeats every sample. */}
							<p>{m.how_often_each_platform()}</p>
							<ul className="mt-1 space-y-0.5">
								{trackedTargets.map((target) => (
									<li key={target.value}>{describeTargetSchedule(target)}</li>
								))}
							</ul>
						</>
					) : (
						m.no_platforms_are_configured()
					)
				}
			/>
			<StatWithTooltip
				icon={IconRefresh}
				label={m.last_updated()}
				value={formatRelativeTime(lastUpdatedAt)}
				tooltip={
					lastUpdatedAt
						? m.the_last_prompts_we({
								date: new Date(lastUpdatedAt).toLocaleString(getLocale()),
							})
						: m.no_evaluations_have_been()
				}
			/>
		</div>
	);
}

function DelayedRunsAlert() {
	return (
		<Alert className="border-amber-300 bg-amber-50 text-amber-950">
			<IconAlertTriangle />
			<AlertTitle>{m.evaluations_delayed()}</AlertTitle>
			<AlertDescription>{m.check_worker_and_api_keys()}</AlertDescription>
		</Alert>
	);
}

function EmptyOverview({
	summary,
	trackingState,
	promptCount = 0,
}: {
	summary: DashboardSummaryResponse;
	trackingState?: BrandTrackingState;
	promptCount?: number;
}) {
	const params = useBrandParams();
	const setFilters = useFilterNavigate();
	const { model, lookback, tags, countries, languages, clearFilters } = useListFilters();
	const filtered = model !== ALL_MODELS_VALUE || tags.length + countries.length + languages.length > 0;
	const allTime = lookback === "all";
	const hasPrompts = promptCount > 0;
	const enabled = summary.totalPrompts > 0;
	let title = m.no_data_yet();
	let message = hasPrompts ? m.you_have_prompts_configured() : m.set_up_prompts_to();
	let action = (
		<Link
			to="/app/org/$org/brand/$brand/settings/prompts"
			params={params}
			className={buttonVariants({ variant: "outline" })}
		>
			{enabled ? m.view_your_prompts() : hasPrompts ? m.edit_prompts() : m.set_up_prompts()}
			<IconArrowRight />
		</Link>
	);

	if (filtered) {
		title = m.no_matching_evaluations();
		message = m.no_results_match_your();
		action = (
			<Button variant="outline" onClick={clearFilters}>
				{m.clear_filters()}
			</Button>
		);
	} else if (enabled && summary.hasHistory && !allTime) {
		title = m.no_evaluations_in_range();
		message = m.try_a_wider_date_range();
		action = (
			<Button variant="outline" onClick={() => setFilters({ lookback: "all" })}>
				{m.view_all_time()}
			</Button>
		);
	} else if (trackingState === "paused") {
		title = m.tracking_paused_title();
		message = m.resolve_payment_to_resume();
		action = (
			<Link
				to="/app/org/$org/settings/billing"
				params={{ org: params.org }}
				className={buttonVariants({ variant: "outline" })}
			>
				{m.billing()}
			</Link>
		);
	} else if (trackingState === "disabled") {
		title = m.tracking_paused_title();
		message = m.tracking_disabled_for_brand();
	} else if (enabled) {
		if (!summary.runsDelayed && !summary.hasHistory) title = m.waiting_for_first_evaluation();
		message = m.results_appear_automatically();
	}

	return (
		<div className="flex flex-1 flex-col items-center justify-center p-8 max-w-xl mx-auto text-center">
			<div className="rounded-full bg-muted p-4 mb-6">
				<IconClock className="h-10 w-10 text-muted-foreground" />
			</div>
			<h2 className="text-2xl font-bold mb-3">{title}</h2>
			<p className="text-muted-foreground mb-6 text-balance">{message}</p>
			{action}
		</div>
	);
}

function ResearchBrandData({ brandId, clientConfig }: { brandId: string; clientConfig?: ClientConfig }) {
	return (
		<div className="space-y-6 max-w-2xl p-4">
			<div className="space-y-2">
				<h2 className="text-2xl font-bold">{m.research_brand_data()}</h2>
				<p className="text-muted-foreground text-balance">{m.we_will_analyze_your()}</p>
			</div>
			<PromptWizard
				onComplete={() => {
					const template = clientConfig?.branding.onboardingRedirectUrlTemplate;
					if (template) window.location.href = template.replace("{brandId}", brandId);
				}}
			/>
		</div>
	);
}

/** Mirrors the brand's active prompt count onto the PostHog person. */
function useReportedPromptCount(totalPrompts: number | undefined) {
	useEffect(() => {
		if (totalPrompts != null) setPersonProperties({ active_prompt_count: totalPrompts });
	}, [totalPrompts]);
}

function OverviewFigures({
	summary,
	loading,
	failed,
}: {
	summary?: DashboardSummaryResponse;
	loading: boolean;
	failed: boolean;
}) {
	if (failed) {
		return <p className="py-8 text-center text-sm text-muted-foreground">{m.couldnt_load_overview_right()}</p>;
	}
	const landscape = summary?.landscape;
	return (
		<>
			<div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
				{LANDSCAPE_METRICS.map((metric) => (
					<HeadlineCard
						key={metric}
						metric={metric}
						card={summary?.cards[metric]}
						rank={landscape ? brandRank(landscape, metric) : 0}
						loading={loading}
					/>
				))}
			</div>
			<CompetitiveLandscape landscape={landscape} loading={loading} />
		</>
	);
}

function OverviewResults({
	summary,
	brand,
	loading,
	failed,
}: {
	summary?: DashboardSummaryResponse;
	brand?: { trackingState: BrandTrackingState; promptCount: number };
	loading: boolean;
	failed: boolean;
}) {
	if (!loading && summary?.totalRuns === 0) {
		return <EmptyOverview summary={summary} trackingState={brand?.trackingState} promptCount={brand?.promptCount} />;
	}
	return <OverviewFigures summary={summary} loading={loading} failed={failed} />;
}

// A brand that failed to load also lands on the wizard, the safe fallback.
function showsOnboarding(isLoading: boolean, brand: { trackingState: BrandTrackingState } | undefined): boolean {
	if (isLoading) return false;
	return !brand || brand.trackingState === "onboarding";
}

function DashboardPage() {
	const brandId = useBrandId();
	const { data: brand, isLoading: isLoadingBrand } = useBrand();
	const { model, lookback, tags, countries, languages } = useListFilters();
	const modelParam = model === ALL_MODELS_VALUE ? undefined : model;
	const { data: promptsSummary } = usePromptsSummary(brandId, { lookback, model: modelParam });
	const {
		data: summary,
		isLoading: isLoadingSummary,
		isPlaceholderData,
		error: summaryError,
	} = useDashboardSummary(brand?.id, {
		lookback,
		model: modelParam,
		tags,
		countries,
		languages,
	});
	const narrowed = tags.length > 0 || countries.length > 0 || languages.length > 0;
	useReportedPromptCount(narrowed ? undefined : summary?.totalPrompts);
	const context = useRouteContext({ from: BRAND_ROUTE_ID }) as { clientConfig?: ClientConfig };
	const clientConfig = context.clientConfig;
	// The footer reports what this brand actually runs, resolved server-side.
	const trackedTargets = brand?.trackedTargets ?? [];
	// An empty state explains the filters it was fetched for, so it can't stand in for the next ones.
	const loading = isLoadingBrand || isLoadingSummary || (isPlaceholderData && summary?.totalRuns === 0);

	if (showsOnboarding(isLoadingBrand, brand)) {
		return <ResearchBrandData brandId={brandId} clientConfig={clientConfig} />;
	}

	return (
		<div className="flex flex-1 flex-col">
			{/* Wide screens fit the page to the viewport below the 4rem site header, the inset's margins and
			    borders, and the page content's padding, so a long list of competitors scrolls inside the
			    landscape instead of the page. */}
			<div className="flex w-full max-w-[1600px] flex-col gap-4 xl:h-[max(40rem,calc(100svh-8rem-2px))]">
				<PageHeader
					title={m.overview()}
					subtitle={m.how_ai_answers_talk()}
					infoContent={<p>{m.each_figure_counts_every()}</p>}
				>
					<FilterSection>
						<FilterBar
							availableTags={promptsSummary?.availableTags ?? []}
							trackedTargets={trackedTargets}
							showSearch={false}
							showModelSelector
						/>
					</FilterSection>
				</PageHeader>

				{summary?.runsDelayed && <DelayedRunsAlert />}

				<OverviewResults summary={summary} brand={brand} loading={loading} failed={!!summaryError && !summary} />

				<section className="shrink-0 pt-2">
					<TrackingStats
						loading={loading}
						totalPrompts={summary?.totalPrompts ?? 0}
						totalRuns={summary?.totalRuns ?? 0}
						lastUpdatedAt={summary?.lastUpdatedAt ?? null}
						delayHours={brand?.delayOverrideHours ?? clientConfig?.defaultDelayHours ?? 24}
						trackedTargets={trackedTargets}
					/>
				</section>
			</div>
		</div>
	);
}
