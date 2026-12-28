import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@workspace/ui/components/chart";
import { cn } from "@workspace/ui/lib/utils";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { type DateBucket, formatBucket } from "@/lib/chart-buckets";
import { formatShortDate } from "@/lib/chart-utils";
import { ChartRangeSelect } from "./chart-range-select";

export interface CompanyTrend {
	name: string;
	isBrand: boolean;
	color: string;
	/** One value per entry of `buckets`. */
	values: (number | null)[];
}

/** Series keys are indexes rather than names, which can hold characters a CSS variable can't. */
const keyOf = (index: number) => `c${index}`;

const MARGIN = { top: 12, right: 8, bottom: 0, left: 0 };
const X_AXIS_HEIGHT = 30;
const Y_AXIS_WIDTH = 44;
const PLOT_INSETS = { ...MARGIN, bottom: X_AXIS_HEIGHT, left: Y_AXIS_WIDTH };

export function CompanyTrendChart({
	buckets,
	companies,
	format,
	lowerIsBetter = false,
	height = 260,
	onSelectRange,
}: {
	buckets: DateBucket[];
	companies: CompanyTrend[];
	format: (value: number) => string;
	/** Flips the axis so an improving line still rises. */
	lowerIsBetter?: boolean;
	/** "fill" stretches to the parent's height, which must be bounded. */
	height?: number | "fill";
	/** Called with the days a drag across the chart takes in. */
	onSelectRange?: (range: DateBucket) => void;
}) {
	const fill = height === "fill";
	const config: ChartConfig = Object.fromEntries(
		companies.map((c, i) => [keyOf(i), { label: c.name, color: c.color }]),
	);
	const bucketByEnd = new Map(buckets.map((bucket) => [bucket.end, bucket]));
	const data = buckets.map((bucket, d) => ({
		date: bucket.end,
		...Object.fromEntries(companies.map((c, i) => [keyOf(i), c.values[d]])),
	}));
	return (
		<div className={cn(fill && "flex h-full flex-col")}>
			<ChartRangeSelect
				buckets={buckets}
				insets={PLOT_INSETS}
				onSelect={onSelectRange}
				className={cn(fill && "flex min-h-0 flex-1 flex-col")}
			>
				<ChartContainer
					config={config}
					className={cn("aspect-auto w-full", fill && "min-h-0 flex-1")}
					style={fill ? undefined : { height }}
				>
					<LineChart data={data} margin={MARGIN}>
						<CartesianGrid vertical={false} />
						<XAxis
							dataKey="date"
							tickLine={false}
							axisLine={false}
							tickMargin={8}
							height={X_AXIS_HEIGHT}
							minTickGap={32}
							tickFormatter={formatShortDate}
						/>
						<YAxis
							tickLine={false}
							axisLine={false}
							tickMargin={8}
							width={Y_AXIS_WIDTH}
							reversed={lowerIsBetter}
							domain={lowerIsBetter ? [1, "auto"] : [0, "auto"]}
							allowDecimals={!lowerIsBetter}
							tickCount={6}
							tickFormatter={format}
						/>
						<ChartTooltip
							cursor={false}
							content={
								<ChartTooltipContent
									indicator="dot"
									labelFormatter={(value) => {
										const end = String(value);
										return formatBucket(bucketByEnd.get(end) ?? { start: end, end });
									}}
									// A custom formatter replaces the stock row, swatch included, so it draws its own.
									formatter={(value, name) => (
										<>
											<span
												className="size-2.5 shrink-0 rounded-[2px]"
												style={{ backgroundColor: config[name as string]?.color }}
											/>
											<span className="flex flex-1 justify-between gap-4">
												<span className="text-muted-foreground">{config[name as string]?.label}</span>
												<span className="font-mono tabular-nums">{format(Number(value))}</span>
											</span>
										</>
									)}
								/>
							}
						/>
						{companies.map((c, i) => (
							<Line
								key={c.name}
								dataKey={keyOf(i)}
								type="bump"
								stroke={`var(--color-${keyOf(i)})`}
								strokeWidth={c.isBrand ? 3 : 2}
								dot={
									c.isBrand
										? { r: 3, fill: `var(--color-${keyOf(i)})`, strokeWidth: 0 }
										: { r: 2.25, fill: "var(--card)", stroke: `var(--color-${keyOf(i)})`, strokeWidth: 1.5 }
								}
								connectNulls
								isAnimationActive={false}
							/>
						))}
					</LineChart>
				</ChartContainer>
			</ChartRangeSelect>
			<div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-2">
				{companies.map((c) => (
					<span key={c.name} className="flex items-center gap-1.5 text-xs text-muted-foreground">
						<span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: c.color }} />
						{c.name}
					</span>
				))}
			</div>
		</div>
	);
}
