import { Link } from "@tanstack/react-router";
import type { Market } from "@workspace/config/markets";
import { CountryFlag } from "@workspace/ui/brand/country-flag";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Popover, PopoverContent, PopoverTrigger } from "@workspace/ui/components/popover";
import { Separator } from "@workspace/ui/components/separator";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { List } from "lucide-react";
import { Fragment, memo, useCallback, useMemo } from "react";
import { useOptionalChartDataContext } from "@/contexts/chart-data-context";
import { useChartExport } from "@/hooks/use-chart-export";
import { useBrandParams } from "@/hooks/use-route-params";
import { visibilityBadgeProps } from "@/lib/chart-utils";
import type { LookbackPeriod } from "@/lib/lookback";
import { languageName } from "@/lib/market-names";
import { m } from "@/paraglide/messages.js";
import { BaseChart } from "./base-chart";
import { ChartActionsFooter } from "./chart-footer";

function PlaceholderBars({ heights }: { heights: readonly number[] }) {
	const bars = heights.map((height, index) => ({ key: `bar-${index}`, height }));
	return (
		<div className="h-16 w-full mb-3 flex items-end justify-center gap-[3px]">
			{bars.map((bar) => (
				<div key={bar.key} className="w-1.5 rounded-sm bg-muted-foreground/10" style={{ height: `${bar.height}%` }} />
			))}
		</div>
	);
}

function PromptTitle({ name, highlight }: { name: string; highlight: string }) {
	const term = highlight.trim();
	if (!term) return <CardTitle className="text-sm">{name}</CardTitle>;

	const pattern = new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
	const segments = name.split(pattern).map((part, index) => ({
		key: `${index}-${part.slice(0, 8)}`,
		part,
		isMatch: part.toLowerCase() === term.toLowerCase(),
	}));

	return (
		<CardTitle className="text-sm">
			{segments.map((segment) =>
				segment.isMatch ? (
					<mark key={segment.key} className="bg-yellow-200 rounded-sm">
						{segment.part}
					</mark>
				) : (
					<Fragment key={segment.key}>{segment.part}</Fragment>
				),
			)}
		</CardTitle>
	);
}

export interface PromptCardVariant {
	id: string;
	value: string;
	market?: Market | null;
}

const NO_VARIANTS: PromptCardVariant[] = [];

function VariantsHint({ variants }: { variants: PromptCardVariant[] }) {
	const params = useBrandParams();
	if (variants.length === 0) return null;
	const label = m.cached_prompt_chart_variants_count({ count: variants.length });
	return (
		<Popover>
			<PopoverTrigger
				openOnHover
				render={
					<Button type="button" variant="ghost" size="sm" aria-label={label} className="h-6 shrink-0 gap-1 px-1.5" />
				}
			>
				<List className="size-3.5" />
				<span className="text-xs tabular-nums">{variants.length}</span>
			</PopoverTrigger>
			<PopoverContent align="start" initialFocus={false} className="w-[32rem] max-w-[calc(100vw-2rem)] p-0">
				<p className="border-b px-3 py-2 text-xs font-medium text-muted-foreground">{m.common_variants()}</p>
				<ul className="divide-y text-left text-sm">
					{variants.map((variant) => (
						<li key={variant.id}>
							<Link
								to="/app/org/$org/brand/$brand/prompts/$promptId"
								params={{ ...params, promptId: variant.id }}
								search={{ variants: variant.id }}
								className="flex items-baseline justify-between gap-3 px-3 py-2 outline-none hover:bg-accent focus-visible:bg-accent"
							>
								<span className="min-w-0 text-left">{variant.value}</span>
								{variant.market && (
									<span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
										<CountryFlag country={variant.market.country} />
										{languageName(variant.market.language)}
									</span>
								)}
							</Link>
						</li>
					))}
				</ul>
			</PopoverContent>
		</Popover>
	);
}

export function PromptChartSkeleton() {
	return (
		<Card className="py-3 gap-3">
			<CardHeader className="flex justify-between items-center px-3">
				<Skeleton className="h-4 w-48" />
				<Skeleton className="h-5 w-24 rounded-full" />
			</CardHeader>
			<Separator className="py-0 my-0" />
			<CardContent className="pl-0 pr-6">
				<div className="h-[250px] flex items-center justify-center">
					<div className="space-y-2">
						<Skeleton className="h-4 w-32 mx-auto" />
						<div className="flex justify-center space-x-2">
							<div className="h-2 w-2 bg-primary/20 rounded-full animate-pulse" />
							<div className="h-2 w-2 bg-primary/20 rounded-full animate-pulse [animation-delay:0.2s]" />
							<div className="h-2 w-2 bg-primary/20 rounded-full animate-pulse [animation-delay:0.4s]" />
						</div>
					</div>
				</div>
			</CardContent>
			<Separator className="py-0 my-0" />
			<CardFooter className="flex items-center justify-between px-3 pt-3 pb-0">
				<div className="flex items-center gap-2">
					<Skeleton className="h-6 w-16 rounded" />
					<Skeleton className="h-6 w-24 rounded" />
				</div>
				<Skeleton className="h-6 w-20 rounded" />
			</CardFooter>
		</Card>
	);
}

export interface CachedPromptChartProps {
	promptId: string;
	promptName: string;
	brandId: string;
	lookback: LookbackPeriod;
	/** Current model filter from the URL. "all" = no filter. */
	selectedModel?: string;
	/** The targets this brand runs, as filter values — passed down so the export /
	 *  optimize button can offer them; don't include the "all" sentinel here. */
	availableModels: string[];
	searchHighlight?: string;
	/** Distinguishes first evaluation from an empty selected time window. */
	hasEverBeenEvaluated?: boolean;
	variants?: PromptCardVariant[];
}

// Memoized: when a sibling filter / react-query state change re-renders
// VirtualizedPromptList with identical props, 30+ of these don't need to
// walk their internal useMemos again.
export const CachedPromptChart = memo(function CachedPromptChart({
	promptId,
	promptName,
	brandId,
	lookback = "1m",
	selectedModel = "all",
	availableModels,
	searchHighlight = "",
	hasEverBeenEvaluated = false,
	variants = NO_VARIANTS,
}: CachedPromptChartProps) {
	const chartContext = useOptionalChartDataContext();

	const chartData = useMemo(() => {
		if (!chartContext) return null;
		return chartContext.getChartDataForPrompt(promptId);
	}, [chartContext, promptId]);

	const fileName = chartContext?.brand
		? `${chartContext.brand.name}-${promptName.replace(/[^a-zA-Z0-9]/g, "_").substring(0, 50)}`
		: `chart-${promptName.replace(/[^a-zA-Z0-9]/g, "_").substring(0, 50)}`;
	const { isExporting, handleExport, portal: exportPortal } = useChartExport(fileName);

	const brand = chartContext?.brand ?? null;
	const competitors = chartContext?.competitors;
	const data = chartData?.chartData;
	const totalRuns = chartData?.totalRuns ?? 0;
	const hasVisibilityData = chartData?.hasVisibilityData ?? false;
	const lastBrandVisibility = chartData?.lastBrandVisibility ?? null;

	const handleDownload = useCallback(() => {
		if (!brand || !data || !competitors) return;
		handleExport({
			promptName,
			visibility: lastBrandVisibility,
			data,
			lookback,
			brand,
			competitors,
		});
	}, [handleExport, promptName, lastBrandVisibility, data, lookback, brand, competitors]);

	const heading = (
		<div className="flex min-w-0 items-center gap-2">
			<PromptTitle name={promptName} highlight={searchHighlight} />
			<VariantsHint variants={variants} />
		</div>
	);

	if (!chartContext || chartContext.isLoading || !chartData) {
		return <PromptChartSkeleton />;
	}

	// No runs state - distinguish between "never evaluated" vs "no data in selected window"
	if (totalRuns === 0) {
		const isFirstEval = !hasEverBeenEvaluated;

		return (
			<Card className="py-3 gap-3">
				<CardHeader className="flex justify-between items-center px-3">{heading}</CardHeader>
				<Separator className="py-0 my-0" />
				{/* h-[300px] instead of h-[250px] to compensate for the missing footer section,
				   keeping overall card height consistent with data-filled cards for virtualization */}
				<CardContent className="px-3">
					<div className="h-[300px] flex items-center justify-center">
						<div className="flex flex-col items-center text-center max-w-xs">
							{isFirstEval ? (
								<>
									<div className="flex space-x-1.5 mb-3">
										<div className="h-2 w-2 rounded-full bg-muted-foreground/30 animate-pulse" />
										<div className="h-2 w-2 rounded-full bg-muted-foreground/30 animate-pulse [animation-delay:0.2s]" />
										<div className="h-2 w-2 rounded-full bg-muted-foreground/30 animate-pulse [animation-delay:0.4s]" />
									</div>
									<p className="text-sm font-medium text-muted-foreground">
										{m.cached_prompt_chart_evaluating_for_the_first_time()}
									</p>
									<p className="text-xs text-muted-foreground/70 mt-1">
										{m.cached_prompt_chart_results_will_appear_here_shortly()}
									</p>
								</>
							) : (
								<>
									<PlaceholderBars heights={[20, 35, 15, 45, 25, 40, 30, 50, 20, 35, 45, 28]} />
									<p className="text-sm font-medium text-muted-foreground">
										{m.cached_prompt_chart_no_data_in_selected_time_range()}
									</p>
									<p className="text-xs text-muted-foreground/70 mt-1">
										{m.cached_prompt_chart_try_selecting_a_longer_time_period()}
									</p>
								</>
							)}
						</div>
					</div>
				</CardContent>
			</Card>
		);
	}

	if (!hasVisibilityData) {
		return (
			<>
				{exportPortal}
				<Card className="py-3 gap-3">
					<CardHeader className="flex justify-between items-center px-3">{heading}</CardHeader>
					<Separator className="py-0 my-0" />
					<CardContent className="px-3">
						<div className="h-[250px] flex items-center justify-center">
							<div className="flex flex-col items-center text-center max-w-xs">
								<PlaceholderBars heights={[10, 15, 8, 12, 10, 14, 8, 12, 10, 15, 12, 9]} />
								<p className="text-sm font-medium text-muted-foreground">
									{m.cached_prompt_chart_no_brands_found_in_responses()}
								</p>
								<p className="text-xs text-muted-foreground/70 mt-1">
									{m.cached_prompt_chart_your_brand_and_competitors_werent_mentioned()}
								</p>
							</div>
						</div>
					</CardContent>
					<div className="print:hidden">
						<ChartActionsFooter
							promptId={promptId}
							brandId={brandId}
							promptName={promptName}
							onDownload={handleDownload}
							isDownloading={isExporting}
							selectedModel={selectedModel}
							availableModels={availableModels}
							lookback={lookback}
						/>
					</div>
				</Card>
			</>
		);
	}

	return (
		<>
			{exportPortal}
			<Card className="py-3 gap-3">
				<CardHeader className="flex justify-between items-center px-3">
					{heading}
					{lastBrandVisibility !== null && (
						<Badge
							variant={visibilityBadgeProps(lastBrandVisibility).variant}
							className={visibilityBadgeProps(lastBrandVisibility).className}
						>
							{m.cached_prompt_chart_visibility({ lastBrandVisibility })}
						</Badge>
					)}
				</CardHeader>
				<Separator className="py-0 my-0" />
				<CardContent className="pl-0 pr-6">
					{brand && data && competitors && (
						<BaseChart data={data} lookback={lookback} brand={brand} competitors={competitors} />
					)}
				</CardContent>
				<div className="print:hidden">
					<ChartActionsFooter
						promptId={promptId}
						brandId={brandId}
						promptName={promptName}
						onDownload={handleDownload}
						isDownloading={isExporting}
						selectedModel={selectedModel}
						availableModels={availableModels}
						lookback={lookback}
					/>
				</div>
			</Card>
		</>
	);
});
