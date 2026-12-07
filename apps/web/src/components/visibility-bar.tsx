import { IconInfoCircle } from "@tabler/icons-react";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { Area, AreaChart, Tooltip as ChartTooltip, ResponsiveContainer, YAxis } from "recharts";
import { RichMessage } from "@/components/rich-message";
import { formatShortDate, getDaysFromLookback } from "@/lib/chart-utils";
import type { LookbackPeriod } from "@/lib/lookback";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";

interface VisibilityTimeSeriesPoint {
	date: string;
	visibility: number | null;
}

interface VisibilityBarProps {
	currentVisibilityPct: number;
	totalRuns: number;
	totalPrompts: number;
	totalCitations: number;
	visibilityTimeSeries: VisibilityTimeSeriesPoint[];
	lookback: LookbackPeriod;
	isLoading?: boolean;
}

function getVisibilityColors(value: number) {
	if (value > 75) {
		return {
			bg: "bg-emerald-50",
			text: "text-emerald-600",
			border: "border-emerald-200",
			muted: "text-emerald-600/70",
			stroke: "#10b981",
			fill: "#10b981",
		};
	}
	if (value > 45) {
		return {
			bg: "bg-amber-50",
			text: "text-amber-600",
			border: "border-amber-200",
			muted: "text-amber-600/70",
			stroke: "#f59e0b",
			fill: "#f59e0b",
		};
	}
	return {
		bg: "bg-rose-50",
		text: "text-rose-600",
		border: "border-rose-200",
		muted: "text-rose-600/70",
		stroke: "#ef4444",
		fill: "#ef4444",
	};
}

function PointTooltip({
	active,
	payload,
}: {
	active?: boolean;
	payload?: { payload: { date: string; visibility: number | null } }[];
}) {
	const point = payload?.[0]?.payload;
	if (!active || !point || point.visibility === null) return null;
	return (
		<div className="whitespace-nowrap rounded-md border bg-background px-2 py-1 text-xs shadow-md">
			<span className="text-muted-foreground">{formatShortDate(point.date)}</span>
			<span className="ml-2 font-medium tabular-nums">{Math.round(point.visibility)}%</span>
		</div>
	);
}

export function VisibilityBar({
	currentVisibilityPct,
	totalRuns,
	totalPrompts,
	totalCitations,
	visibilityTimeSeries,
	lookback,
	isLoading = false,
}: VisibilityBarProps) {
	if (isLoading) {
		return <VisibilityBarSkeleton />;
	}

	// Don't render if no data
	if (totalRuns === 0) {
		return null;
	}

	const colors = getVisibilityColors(currentVisibilityPct);
	// A week or less is too few points for the sparkline to read as a trend.
	const showChart = getDaysFromLookback(lookback) > 7;

	const chartData = visibilityTimeSeries.map((point) => ({
		date: point.date,
		value: point.visibility ?? 0,
		visibility: point.visibility,
	}));

	return (
		<div
			className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 min-h-10 px-3 py-2 rounded-lg border ${colors.bg} ${colors.border}`}
		>
			{/* Left side: visibility + chart + info */}
			<div className="flex items-center gap-2 min-w-0 shrink-0">
				<span className={`text-base sm:text-lg font-semibold whitespace-nowrap ${colors.text}`}>
					{currentVisibilityPct}% <span className="font-normal">{m.common_visibility()}</span>
				</span>

				{showChart && (
					<div className="w-24 h-6 hidden sm:block shrink-0">
						<ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 1, height: 1 }}>
							<AreaChart data={chartData} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
								<YAxis domain={[0, "auto"]} hide />
								<ChartTooltip
									cursor={{ stroke: colors.stroke, strokeOpacity: 0.4 }}
									content={<PointTooltip />}
									allowEscapeViewBox={{ x: true, y: true }}
									wrapperStyle={{ zIndex: 50 }}
									isAnimationActive={false}
								/>
								<Area
									type="monotone"
									dataKey="value"
									stroke={colors.stroke}
									fill={colors.fill}
									fillOpacity={0.2}
									strokeWidth={1.5}
									dot={false}
									activeDot={{ r: 2.5, fill: colors.stroke, strokeWidth: 0 }}
									isAnimationActive={false}
									connectNulls
								/>
							</AreaChart>
						</ResponsiveContainer>
					</div>
				)}

				<Tooltip>
					<TooltipTrigger render={<IconInfoCircle className={`h-3.5 w-3.5 shrink-0 ${colors.muted} cursor-help`} />} />
					<TooltipContent side="bottom" className="max-w-xs text-sm">
						{m.visibility_bar_ai_visibility_tooltip({ totalPrompts })}
					</TooltipContent>
				</Tooltip>
			</div>

			{/* Right side: stats */}
			<div className={`flex items-center gap-x-3 whitespace-nowrap text-xs sm:text-sm ${colors.muted}`}>
				<span>
					<RichMessage
						message={m.visibility_bar_prompts_count}
						inputs={{ count: totalPrompts, formatted: totalPrompts.toLocaleString(getLocale()) }}
						tags={{ count: (children) => <span className="font-medium">{children}</span> }}
					/>
				</span>
				<span>
					<RichMessage
						message={m.visibility_bar_runs_count}
						inputs={{ count: totalRuns, formatted: totalRuns.toLocaleString(getLocale()) }}
						tags={{ count: (children) => <span className="font-medium">{children}</span> }}
					/>
				</span>
				<span>
					<RichMessage
						message={m.visibility_bar_citations_count}
						inputs={{ count: totalCitations, formatted: totalCitations.toLocaleString(getLocale()) }}
						tags={{ count: (children) => <span className="font-medium">{children}</span> }}
					/>
				</span>
			</div>
		</div>
	);
}

export function VisibilityBarSkeleton() {
	return (
		<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 min-h-10 px-3 py-2 rounded-lg border bg-muted/30">
			<div className="flex items-center gap-3">
				<Skeleton className="h-6 sm:h-7 w-36" />
				<Skeleton className="h-6 w-24 hidden sm:block" />
			</div>
			<div className="flex items-center gap-x-3">
				<Skeleton className="h-4 sm:h-5 w-16" />
				<Skeleton className="h-4 sm:h-5 w-14" />
				<Skeleton className="h-4 sm:h-5 w-20" />
			</div>
		</div>
	);
}

export function VisibilityBarEmpty() {
	return (
		<div className="flex items-center min-h-10 px-3 py-2 rounded-lg border border-border/60 bg-muted/20">
			<span className="text-sm text-muted-foreground">{m.visibility_bar_no_visibility_data_for_the_selected()}</span>
		</div>
	);
}
