import { IconActivity, IconArrowRight, IconClock, IconInfoCircle, IconList, IconRefresh } from "@tabler/icons-react";
import { createFileRoute, Link, useRouteContext } from "@tanstack/react-router";
import { labelForModelFilter } from "@workspace/config/model-filter";
import type { ClientConfig } from "@workspace/config/types";
import type { BrandTrackingState } from "@workspace/lib/brand-state";
import { buttonVariants } from "@workspace/ui/components/button";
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
import { useListFilters } from "@/hooks/use-list-filters";
import { usePromptsSummary } from "@/hooks/use-prompts-summary";
import { useBrandParams } from "@/hooks/use-route-params";
import { brandRank, LANDSCAPE_METRICS } from "@/lib/landscape";
import { describeTargetSchedule, type TrackedTarget } from "@/lib/model-filter";
import { setPersonProperties } from "@/lib/posthog";
import { pageHead } from "@/lib/route-head";
import { BRAND_ROUTE_ID } from "@/lib/route-subject";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";
import type { DashboardSummaryResponse } from "@/server/dashboard";

function formatRelativeTime(dateString: string | null): string {
	if (!dateString) return m.overview_never();

	const date = new Date(dateString);
	const now = new Date();
	const diffMs = now.getTime() - date.getTime();
	const diffMins = Math.floor(diffMs / 60000);
	const diffHours = Math.floor(diffMs / 3600000);
	const diffDays = Math.floor(diffMs / 86400000);

	if (diffMins < 1) return m.overview_just_now();
	if (diffMins < 60) return m.overview_minutes_ago({ count: diffMins });
	if (diffHours < 24) return m.overview_hours_ago({ count: diffHours });
	if (diffDays < 7) return m.overview_days_ago({ count: diffDays });

	return date.toLocaleDateString(getLocale(), { month: "short", day: "numeric" });
}

function formatRunFrequency(hours: number): string {
	const weeks = Math.floor(hours / (7 * 24));
	const days = Math.floor((hours % (7 * 24)) / 24);
	const remainingHours = hours % 24;

	const parts: string[] = [];
	if (weeks > 0) parts.push(m.overview_weeks_short({ count: weeks }));
	if (days > 0) parts.push(m.overview_days_short({ count: days }));
	if (remainingHours > 0) parts.push(m.overview_hours_short({ count: remainingHours }));

	return m.overview_approximately({ value: parts.length > 0 ? parts.join(" ") : m.overview_hours_short({ count: 1 }) });
}

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/")({
	staticData: { crumb: m.common_overview },
	head: pageHead({ description: m.overview_how_ai_answers_talk_about_your }),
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
			return m.overview_prompts_tracked();
		},
		icon: IconList,
	},
	{
		get label() {
			return m.overview_evaluations();
		},
		icon: IconActivity,
	},
	{
		get label() {
			return m.overview_run_frequency();
		},
		icon: IconClock,
	},
	{
		get label() {
			return m.overview_last_updated();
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
				label={m.overview_prompts_tracked()}
				value={totalPrompts.toLocaleString(getLocale())}
				tooltip={
					trackedTargets.length > 0 ? (
						<>
							<p>{m.overview_prompts_monitored_for_ai_visibility_each()}</p>
							<ul className="mt-1 space-y-0.5">
								{trackedTargets.map((target) => (
									<li key={target.value}>{labelForModelFilter(target.value)}</li>
								))}
							</ul>
						</>
					) : (
						m.overview_prompts_monitored_for_ai_visibility_no()
					)
				}
			/>
			<StatWithTooltip
				icon={IconActivity}
				label={m.overview_evaluations()}
				value={totalRuns.toLocaleString(getLocale())}
				tooltip={m.overview_total_number_of_times_we_have()}
			/>
			<StatWithTooltip
				icon={IconClock}
				label={m.overview_run_frequency()}
				value={formatRunFrequency(delayHours)}
				tooltip={
					trackedTargets.length > 0 ? (
						<>
							{/* One rate for the brand is a summary, not the truth: a
							    grounded call samples far less often than a scraped one,
							    and self-hosted repeats every sample. */}
							<p>{m.overview_how_often_each_platform_is_sampled()}</p>
							<ul className="mt-1 space-y-0.5">
								{trackedTargets.map((target) => (
									<li key={target.value}>{describeTargetSchedule(target)}</li>
								))}
							</ul>
						</>
					) : (
						m.overview_no_platforms_are_configured_for_this()
					)
				}
			/>
			<StatWithTooltip
				icon={IconRefresh}
				label={m.overview_last_updated()}
				value={formatRelativeTime(lastUpdatedAt)}
				tooltip={
					lastUpdatedAt
						? m.overview_the_last_prompts_we_evaluated_for({
								date: new Date(lastUpdatedAt).toLocaleString(getLocale()),
							})
						: m.overview_no_evaluations_have_been_run_yet()
				}
			/>
		</div>
	);
}

/**
 * Shown until the first evaluation lands. What to do next depends on whether
 * any prompt is configured, and whether any of them are enabled.
 */
function AwaitingFirstEvaluation({ totalPrompts, hasPrompts }: { totalPrompts: number; hasPrompts: boolean }) {
	const params = useBrandParams();
	const hasEnabledPrompts = totalPrompts > 0;
	const message = hasEnabledPrompts
		? m.overview_you_are_ready_to_track_your()
		: hasPrompts
			? m.overview_you_have_prompts_configured_but_none()
			: m.overview_set_up_prompts_to_start_tracking();

	return (
		<div className="flex flex-1 flex-col items-center justify-center p-8 max-w-xl mx-auto text-center">
			<div className="rounded-full bg-muted p-4 mb-6">
				<IconClock className="h-10 w-10 text-muted-foreground" />
			</div>
			<h2 className="text-2xl font-bold mb-3">
				{hasEnabledPrompts ? m.overview_waiting_for_first_evaluation() : m.overview_no_data_yet()}
			</h2>
			<p className="text-muted-foreground mb-6 text-balance">{message}</p>
			<div className="flex flex-col gap-3 w-full">
				{hasEnabledPrompts && (
					<div className="flex items-center justify-between p-4 bg-muted/50 rounded-lg">
						<div className="flex items-center gap-2">
							<IconList className="h-5 w-5 text-muted-foreground" />
							<span className="text-sm">{m.overview_prompts_configured_and_enabled()}</span>
						</div>
						<span className="font-semibold">{totalPrompts.toLocaleString(getLocale())}</span>
					</div>
				)}
				<Link
					to="/app/org/$org/brand/$brand/settings/prompts"
					params={params}
					className={buttonVariants({ variant: "outline", className: "w-full" })}
				>
					{hasEnabledPrompts
						? m.overview_view_your_prompts()
						: hasPrompts
							? m.overview_edit_prompts()
							: m.overview_set_up_prompts()}{" "}
					<IconArrowRight className="h-4 w-4 ml-1" />
				</Link>
			</div>
			{hasEnabledPrompts && (
				<p className="text-xs text-muted-foreground mt-6">{m.overview_refresh_this_page_in_a_few()}</p>
			)}
		</div>
	);
}

function ResearchBrandData({ brandId, clientConfig }: { brandId: string; clientConfig?: ClientConfig }) {
	return (
		<div className="space-y-6 max-w-2xl p-4">
			<div className="space-y-2">
				<h2 className="text-2xl font-bold">{m.overview_research_brand_data()}</h2>
				<p className="text-muted-foreground text-balance">{m.overview_we_will_analyze_your_website_and()}</p>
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
		return (
			<p className="py-8 text-center text-sm text-muted-foreground">
				{m.overview_couldnt_load_the_overview_right_now()}
			</p>
		);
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
	const loading = isLoadingBrand || isLoadingSummary;

	if (showsOnboarding(isLoadingBrand, brand)) {
		return <ResearchBrandData brandId={brandId} clientConfig={clientConfig} />;
	}

	// No runs yet (and no filter narrowing them away): nothing to plot, so point at what to do next.
	if (!loading && summary?.totalRuns === 0 && !modelParam && !narrowed) {
		return <AwaitingFirstEvaluation totalPrompts={summary.totalPrompts} hasPrompts={(brand?.promptCount ?? 0) > 0} />;
	}

	return (
		<div className="flex flex-1 flex-col">
			{/* Wide screens fit the page to the viewport below the 4rem site header, the inset's margins and
			    borders, and the page content's padding, so a long list of competitors scrolls inside the
			    landscape instead of the page. */}
			<div className="flex w-full max-w-[1600px] flex-col gap-4 xl:h-[max(40rem,calc(100svh-8rem-2px))]">
				<PageHeader
					title={m.common_overview()}
					subtitle={m.overview_how_ai_answers_talk_about_your()}
					infoContent={<p>{m.overview_each_figure_counts_every_prompts_latest()}</p>}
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

				<OverviewFigures summary={summary} loading={loading} failed={!!summaryError && !summary} />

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
