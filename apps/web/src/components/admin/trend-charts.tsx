import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@workspace/ui/components/chart";
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { formatNumber } from "@/lib/admin/format";
import { formatLongDate, formatShortDate } from "@/lib/chart-utils";
import { m } from "@/paraglide/messages";
import type { AdminTrends } from "@/server/admin-core";

const BLUE = "#2a78d6";
const ORANGE = "#eb6834";

type SeriesKey = Exclude<keyof AdminTrends["points"][number], "date">;

function TrendCard({
	title,
	description,
	points,
	series,
	bars = false,
}: {
	title: string;
	description?: string;
	points: AdminTrends["points"];
	series: { key: SeriesKey; label: string; color: string }[];
	bars?: boolean;
}) {
	const config: ChartConfig = Object.fromEntries(series.map(({ key, label, color }) => [key, { label, color }]));
	const Chart = bars ? BarChart : LineChart;
	return (
		<Card>
			<CardHeader>
				<CardTitle>{title}</CardTitle>
				{description && <CardDescription>{description}</CardDescription>}
				{series.length > 1 && (
					<div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
						{series.map(({ key, label, color }) => (
							<span key={key} className="flex items-center gap-1.5">
								<span className="size-2.5 rounded-[2px]" style={{ backgroundColor: color }} />
								{label}
								<span className="font-medium text-foreground tabular-nums">
									{formatNumber(points.at(-1)?.[key] ?? 0)}
								</span>
							</span>
						))}
					</div>
				)}
			</CardHeader>
			<CardContent className="mt-auto">
				<ChartContainer config={config} className="aspect-auto h-[180px] w-full">
					<Chart data={points} accessibilityLayer>
						<CartesianGrid vertical={false} />
						<XAxis
							dataKey="date"
							tickLine={false}
							axisLine={false}
							tickMargin={8}
							minTickGap={40}
							tickFormatter={formatShortDate}
						/>
						<YAxis
							tickLine={false}
							axisLine={false}
							width={48}
							allowDecimals={false}
							tickFormatter={(value) => formatNumber(Number(value))}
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
									fill={color}
									radius={[4, 4, 0, 0]}
									maxBarSize={24}
									isAnimationActive={false}
								/>
							) : (
								<Line key={key} dataKey={key} stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
							),
						)}
					</Chart>
				</ChartContainer>
			</CardContent>
		</Card>
	);
}

export function TrendCharts({ trends }: { trends: AdminTrends }) {
	const { points, stepDays, totalRuns } = trends;
	const step = stepDays > 1 ? ` · ${m.trend_step_days({ days: stepDays })}` : "";
	return (
		<div className="grid gap-4 lg:grid-cols-3">
			<TrendCard
				title={m.runs()}
				description={m.runs_in_window({ formatted: formatNumber(totalRuns) }) + step}
				points={points}
				series={[{ key: "runs", label: m.runs(), color: BLUE }]}
				bars
			/>
			<TrendCard
				title={m.brands()}
				points={points}
				series={[
					{ key: "brands", label: m.all_brands(), color: BLUE },
					{ key: "activeBrands", label: m.active_brands_series(), color: ORANGE },
				]}
			/>
			<TrendCard
				title={m.prompts()}
				description={m.prompts_trend_description()}
				points={points}
				series={[
					{ key: "enabledPrompts", label: m.enabled(), color: BLUE },
					{ key: "disabledPrompts", label: m.disabled(), color: ORANGE },
				]}
			/>
		</div>
	);
}
