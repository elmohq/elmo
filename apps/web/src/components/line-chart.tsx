import { defineChart, dot, lineY, whenFocused } from "@tanstack/charts";
import { d3Curve } from "@tanstack/charts/d3/shape";
import { decorative } from "@tanstack/charts/mark/decorative";
import { Chart } from "@tanstack/charts/react/tooltip";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { scalePoint } from "@tanstack/charts/scales/point";
import { tooltip } from "@tanstack/charts/tooltip";
import { curveBumpX } from "d3-shape";
import type { CSSProperties, MouseEvent, ReactNode } from "react";
import { useChartRangeSelect } from "@/hooks/use-chart-range-select";
import { bucketOfPoint, type DateBucket, formatBucket } from "@/lib/chart-buckets";
import { type ChartDataPoint, formatShortDate, isExtendedDataPoint } from "@/lib/chart-utils";
import { m } from "@/paraglide/messages";

export interface LineSeries {
	id: string;
	label: string;
	color: string;
	primary: boolean;
}

interface Row {
	date: string;
	series: string;
	value: number;
	extended: boolean;
}

const bump = d3Curve(curveBumpX);
const Y_AXIS_WIDTH = 60;
const EDGE_MARGIN = 5;
const X_AXIS_HEIGHT = 30;
const TICK_LABEL_GAP = 14;
const DATE_LABEL_SPACING = 70;
const Y_MAX = 100;
const Y_TICKS = [0, 20, 40, 60, 80, 100];
const BRAND_STROKE_WIDTH = 3;
const COMPETITOR_STROKE_WIDTH = 2;
const DIMMED_OPACITY = 0.25;
const DOT_RING_WIDTH = 1.5;
// The tooltip body below draws its own surface.
const BARE_TOOLTIP = {
	"--ts-chart-tooltip-background": "transparent",
	"--ts-chart-tooltip-border": "0",
	"--ts-chart-tooltip-shadow": "none",
	"--ts-chart-tooltip-padding": "0",
} as CSSProperties;

const INTERACTION = {
	focus: "group-x",
	focusRing: false,
	maxFocusDistance: Number.POSITIVE_INFINITY,
	tooltip: {
		use: tooltip,
		anchor: "pointer",
		placement: ["bottom-right", "bottom-left", "top-right", "top-left"],
		offset: 10,
	},
} as const;

function definitionFor(data: ChartDataPoint[], series: LineSeries[], activeSeries: string | null) {
	const dates = data.map((point) => point.date);
	const lastDate = dates.length > 1 ? dates.at(-1) : undefined;
	const layers = series.map((line) => {
		const rows: Row[] = data.flatMap((point) => {
			const value = point[line.id];
			return typeof value === "number"
				? [{ date: point.date, series: line.id, value, extended: isExtendedDataPoint(point, line.id) }]
				: [];
		});
		const observed = rows.filter((row) => !row.extended);
		const opacity = activeSeries && activeSeries !== line.id ? DIMMED_OPACITY : 1;
		const stroke = {
			stroke: line.color,
			strokeWidth: line.primary ? BRAND_STROKE_WIDTH : COMPETITOR_STROKE_WIDTH,
			strokeOpacity: opacity,
			curve: bump,
		};
		const dots = (id: string, size: number) =>
			dot(observed, {
				id,
				x: "date",
				y: "value",
				z: "series",
				...(line.primary
					? { r: size, fill: line.color, fillOpacity: opacity }
					: {
							r: size - DOT_RING_WIDTH / 2,
							fill: "var(--card)",
							stroke: line.color,
							strokeWidth: DOT_RING_WIDTH,
							strokeOpacity: opacity,
						}),
			});
		return {
			// Only the dots answer the pointer, so a day lists each series once and never a carried-over value.
			lines: [
				decorative(
					lineY(rows, {
						id: `${line.id}-dashed`,
						x: "date",
						y: "value",
						strokeDasharray: "4 4",
						lineCap: "butt",
						...stroke,
					}),
				),
				decorative(lineY(observed, { id: `${line.id}-solid`, x: "date", y: "value", ...stroke })),
			],
			dots: dots(line.id, 3),
			focused: whenFocused(dots(`${line.id}-focused`, 5), { match: "x" }),
		};
	});
	// Painted in passes, so one series' dots never sit under another's line.
	const marks = [
		...layers.flatMap((layer) => layer.lines),
		...layers.map((layer) => layer.dots),
		...layers.map((layer) => layer.focused),
	];

	return defineChart(({ width }) => {
		const dayWidth = (width - Y_AXIS_WIDTH - 2 * EDGE_MARGIN) / Math.max(1, dates.length - 1);
		const labelEvery = Math.max(1, Math.ceil(DATE_LABEL_SPACING / dayWidth));
		return {
			marks,
			margin: {
				top: EDGE_MARGIN,
				right: EDGE_MARGIN,
				bottom: X_AXIS_HEIGHT + EDGE_MARGIN,
				left: Y_AXIS_WIDTH + EDGE_MARGIN,
			},
			scales: {
				x: {
					scale: () => scalePoint<string>().domain(dates).padding(0),
					axis: {
						line: false,
						ticks: {
							size: 0,
							padding: TICK_LABEL_GAP,
							format: formatShortDate,
							// Counted back from the end, so the most recent day is always labeled.
							values: dates.filter((_, index) => (dates.length - 1 - index) % labelEvery === 0),
						},
						tickLabels: {
							fontSize: 12,
							opacity: 1,
							thin: false,
							anchor: ({ value }: { value: string }) => (value === lastDate ? "end" : "middle"),
							dx: ({ value }: { value: string }) => (value === lastDate ? EDGE_MARGIN : 0),
						},
					},
				},
				y: {
					// An instance, because the chart infers a factory's domain from the data and drops the zero baseline.
					scale: scaleLinear().domain([0, Y_MAX]),
					grid: true,
					axis: {
						line: false,
						ticks: { size: 0, padding: TICK_LABEL_GAP, values: Y_TICKS, format: (value: number) => `${value}%` },
						tickLabels: { fontSize: 12, opacity: 1 },
					},
				},
			},
		};
	}, INTERACTION);
}

const PLOT_LEFT = Y_AXIS_WIDTH + EDGE_MARGIN;
const PLOT_INSET = PLOT_LEFT + EDGE_MARGIN;

/** Holds the drag's state apart from the chart, so shading a selection never redraws the lines. */
function RangeSelect({
	buckets,
	onSelect,
	children,
}: {
	buckets: DateBucket[];
	onSelect: (range: DateBucket) => void;
	children: ReactNode;
}) {
	const { handlers, selection } = useChartRangeSelect(buckets, onSelect);
	const lastIndex = buckets.length - 1;
	const nearestPoint = (event: MouseEvent<HTMLElement>) => {
		const { left, width } = event.currentTarget.getBoundingClientRect();
		const fraction = (event.clientX - left - PLOT_LEFT) / (width - PLOT_INSET);
		const index = Math.round(Math.min(1, Math.max(0, fraction)) * lastIndex);
		return { activeLabel: buckets[index]?.end };
	};
	const positionOf = (end: string) => buckets.findIndex((bucket) => bucket.end === end) / Math.max(1, lastIndex);
	const edges = selection && [positionOf(selection.x1), positionOf(selection.x2)].sort((a, b) => a - b);
	return (
		<figure
			className="relative flex min-h-0 w-full flex-1 cursor-crosshair select-none flex-col"
			onMouseDown={(event) => handlers.onMouseDown?.(nearestPoint(event), event)}
			onMouseMove={(event) => handlers.onMouseMove?.(nearestPoint(event))}
		>
			{children}
			{edges && (
				<div
					className="pointer-events-none absolute bg-foreground/8"
					style={{
						top: EDGE_MARGIN,
						bottom: X_AXIS_HEIGHT + EDGE_MARGIN,
						left: `calc(${PLOT_LEFT}px + (100% - ${PLOT_INSET}px) * ${edges[0]})`,
						width: `calc((100% - ${PLOT_INSET}px) * ${edges[1] - edges[0]})`,
					}}
				/>
			)}
		</figure>
	);
}

export function LineChart({
	data,
	series,
	activeSeries,
	onSelectRange,
}: {
	data: ChartDataPoint[];
	series: LineSeries[];
	activeSeries: string | null;
	onSelectRange?: (range: DateBucket) => void;
}) {
	const buckets = data.map(bucketOfPoint);
	const bucketByEnd = new Map(buckets.map((bucket) => [bucket.end, bucket]));
	const titleOf = (end: string) => formatBucket(bucketByEnd.get(end) ?? { start: end, end });
	const chart = (
		<Chart
			definition={definitionFor(data, series, activeSeries)}
			ariaLabel={m.visibility_over_time()}
			className="min-h-0 w-full flex-1 text-muted-foreground"
			style={BARE_TOOLTIP}
			renderTooltipBody={({ points }) => (
				<div className="border-border/50 bg-background text-foreground grid min-w-[8rem] items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs shadow-xl">
					<div className="font-medium">{titleOf(String(points[0]?.xValue))}</div>
					<div className="grid gap-1.5">
						{series.map((line) => {
							const point = points.find((candidate) => candidate.datum.series === line.id);
							if (!point) return null;
							return (
								<div key={line.id} className="flex w-full items-center gap-2">
									<div className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: line.color }} />
									<div className="flex flex-1 items-center justify-between gap-4 leading-none">
										<span className="text-muted-foreground">{line.label}</span>
										<span className="text-foreground font-mono tabular-nums">{String(point.yValue)}%</span>
									</div>
								</div>
							);
						})}
					</div>
				</div>
			)}
		/>
	);
	return onSelectRange ? (
		<RangeSelect buckets={buckets} onSelect={onSelectRange}>
			{chart}
		</RangeSelect>
	) : (
		chart
	);
}
