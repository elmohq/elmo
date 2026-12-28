import { Card } from "@workspace/ui/components/card";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@workspace/ui/components/chart";
import { useId } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { formatNumber } from "@/lib/admin/format";
import { formatLongDate, formatShortDate } from "@/lib/chart-utils";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";
import type { AdminTrends } from "@/server/admin-core";

type SeriesKey = Exclude<keyof AdminTrends["points"][number], "date">;

interface Series {
	key: SeriesKey;
	label: string;
	color: string;
}

const compact = (value: number) => value.toLocaleString(getLocale(), { notation: "compact" });

function Change({ now, before }: { now: number; before: number }) {
	const change = now - before;
	if (change === 0) return null;
	return (
		<span className="text-sm text-muted-foreground">
			<span className={`font-medium tabular-nums ${change > 0 ? "text-emerald-600" : "text-red-600"}`}>
				{change > 0 ? "+" : "−"}
				{formatNumber(Math.abs(change))}
			</span>{" "}
			{m.in_this_period()}
		</span>
	);
}

function TrendCard({
	title,
	hint,
	total,
	before,
	points,
	series,
	bars = false,
}: {
	title: string;
	hint?: string;
	total?: number;
	before?: number;
	points: AdminTrends["points"];
	series: Series[];
	bars?: boolean;
}) {
	const gradientId = useId();
	const config: ChartConfig = Object.fromEntries(series.map(({ key, label, color }) => [key, { label, color }]));
	const Chart = bars ? BarChart : AreaChart;
	return (
		<Card className="gap-3 pt-5 pb-3">
			<div className="flex items-start justify-between gap-4 px-6">
				<div>
					<h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
					<p className="mt-1 flex items-baseline gap-2">
						<span className="text-3xl font-semibold tracking-tight tabular-nums">
							{formatNumber(total ?? points.at(-1)?.[series[0].key] ?? 0)}
						</span>
						{before !== undefined && <Change now={points.at(-1)?.[series[0].key] ?? 0} before={before} />}
					</p>
				</div>
				<div className="flex flex-col items-end gap-1 text-xs text-muted-foreground">
					{series.length > 1
						? series.map(({ key, label, color }) => (
								<span key={key} className="flex items-center gap-1.5">
									<span className="size-2 rounded-full" style={{ backgroundColor: color }} />
									{label}
									<span className="font-medium text-foreground tabular-nums">
										{formatNumber(points.at(-1)?.[key] ?? 0)}
									</span>
								</span>
							))
						: hint}
				</div>
			</div>
			<ChartContainer config={config} className="aspect-auto h-[150px] w-full px-3">
				<Chart data={points} accessibilityLayer margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
					<defs>
						{series.map(({ key, color }) => (
							<linearGradient key={key} id={`${gradientId}-${key}`} x1="0" y1="0" x2="0" y2="1">
								<stop offset="0%" stopColor={color} stopOpacity={bars ? 1 : 0.45} />
								<stop offset="100%" stopColor={color} stopOpacity={bars ? 0.65 : 0.04} />
							</linearGradient>
						))}
					</defs>
					<CartesianGrid vertical={false} strokeDasharray="3 3" />
					<XAxis
						dataKey="date"
						tickLine={false}
						axisLine={false}
						tickMargin={8}
						minTickGap={48}
						tickFormatter={formatShortDate}
					/>
					<YAxis
						tickLine={false}
						axisLine={false}
						width={44}
						tickCount={4}
						allowDecimals={false}
						tickFormatter={(value) => compact(Number(value))}
					/>
					<ChartTooltip
						isAnimationActive={false}
						content={
							<ChartTooltipContent className="min-w-[180px]" labelFormatter={(day) => formatLongDate(String(day))} />
						}
					/>
					{series.map(({ key, color }) =>
						bars ? (
							<Bar
								key={key}
								dataKey={key}
								fill={`url(#${gradientId}-${key})`}
								radius={[4, 4, 0, 0]}
								maxBarSize={24}
								isAnimationActive={false}
							/>
						) : (
							<Area
								key={key}
								type="monotone"
								dataKey={key}
								stroke={color}
								strokeWidth={2}
								fill={`url(#${gradientId}-${key})`}
								isAnimationActive={false}
							/>
						),
					)}
				</Chart>
			</ChartContainer>
		</Card>
	);
}

export function TrendCharts({ trends }: { trends: AdminTrends }) {
	const { points, stepDays, totalRuns, before } = trends;
	return (
		<div className="grid gap-4 lg:grid-cols-2">
			<TrendCard
				title={m.all_brands()}
				before={before.brands}
				points={points}
				series={[{ key: "brands", label: m.all_brands(), color: "#3b82f6" }]}
			/>
			<TrendCard
				title={m.active_brands()}
				before={before.activeBrands}
				hint={m.ran_in_last_30_days()}
				points={points}
				series={[{ key: "activeBrands", label: m.active_brands(), color: "#22c55e" }]}
			/>
			<TrendCard
				title={m.enabled_prompts()}
				before={before.enabledPrompts}
				points={points}
				series={[
					{ key: "enabledPrompts", label: m.enabled(), color: "#06b6d4" },
					{ key: "disabledPrompts", label: m.disabled(), color: "#f59e0b" },
				]}
			/>
			<TrendCard
				title={m.runs()}
				hint={stepDays > 1 ? m.each_bar_covers_days({ days: stepDays }) : m.runs_per_day()}
				total={totalRuns}
				points={points}
				series={[{ key: "runs", label: m.runs(), color: "#8b5cf6" }]}
				bars
			/>
		</div>
	);
}
