import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
import { createFileRoute } from "@tanstack/react-router";
import { Badge } from "@workspace/ui/components/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { type ChartConfig, ChartContainer, ChartTooltip } from "@workspace/ui/components/chart";
import { ArrowRight, ArrowUpRight, Tombstone } from "lucide-react";
import { type CSSProperties, Fragment, type ReactNode, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { externalRel } from "@/lib/external-link";
import { breadcrumbJsonLd, canonicalUrl, ogMeta } from "@/lib/seo";
import { getStatusData } from "@/lib/status";
import {
	buildStatusMatrix,
	type CellAvailability,
	dedupeEntries,
	formatLatency,
	formatModel,
	formatProvider,
	getLatest,
	type MatrixCell,
	type MetricStats,
	MODEL_API_CATEGORIES,
	PROVIDER_FILTER_LABELS,
	PROVIDER_FILTER_ORDER,
	parseTarget,
	passRate,
	providerAffiliateUrl,
	providerCategory,
	providerColumnLabel,
	providerPhrase,
	type RateTier,
	type RunStats,
	rateTier,
	retiredSurfaceReason,
	retiredTargetNotice,
	runStats,
	type StatusEntry,
	type TargetStatus,
	unavailableReason,
} from "@/lib/status-helpers";

const title = "Provider Status · Elmo";
const description = "Real-time status and performance monitoring for AI search provider integrations.";

export const Route = createFileRoute("/status")({
	head: () => ({
		meta: [
			{ title },
			{ name: "description", content: description },
			...ogMeta({ title, description, path: "/status", image: "/og/status.png" }),
		],
		links: [{ rel: "canonical", href: canonicalUrl("/status") }],
		scripts: [
			breadcrumbJsonLd([
				{ name: "Home", path: "/" },
				{ name: "Status", path: "/status" },
			]),
		],
	}),
	loader: () => getStatusData(),
	component: StatusPage,
});

// ─── Helpers ──────────────────────────────────────────────────────────────

function groupByModel(data: TargetStatus[]) {
	const groups: Record<string, TargetStatus[]> = {};
	for (const d of data) {
		const { model } = parseTarget(d.target);
		if (!groups[model]) groups[model] = [];
		groups[model].push(d);
	}
	return groups;
}

// Tailwind classes per uptime tier for the light-themed matrix. Data cells are
// light; the row/column health cells sit one shade darker; the overall corner
// is solid.
const TIER_CELL: Record<RateTier, string> = {
	up: "bg-green-100 text-green-800",
	warn: "bg-amber-100 text-amber-800",
	down: "bg-red-100 text-red-800",
	none: "bg-zinc-100 text-zinc-400",
};
const TIER_CELL_AVG: Record<RateTier, string> = {
	up: "bg-green-200 text-green-900",
	warn: "bg-amber-200 text-amber-900",
	down: "bg-red-200 text-red-900",
	none: "bg-zinc-100 text-zinc-400",
};
const TIER_SOLID: Record<RateTier, string> = {
	up: "bg-green-600 text-white",
	warn: "bg-amber-500 text-white",
	down: "bg-red-600 text-white",
	none: "bg-zinc-300 text-white",
};

// Diagonal hatch marking "not available" cells — a combination that can't exist,
// distinct from the flat dot used for combinations Elmo just doesn't track yet.
const HATCH_BG =
	"repeating-linear-gradient(-45deg, rgb(228 228 231) 0, rgb(228 228 231) 1px, transparent 1px, transparent 6px)";

// ─── Tooltips ─────────────────────────────────────────────────────────────

// One fixed width per tooltip kind, so the stat columns line up from cell to cell.
const TIP_WIDTH = 344;
const RUN_TIP_WIDTH = 208;

function HoverTip({
	tip,
	width = TIP_WIDTH,
	label,
	tabIndex,
	interactive,
	className,
	style,
	children,
}: {
	tip: ReactNode;
	width?: number;
	label?: string;
	/** -1 for triggers that repeat per run, which would otherwise flood the tab order. */
	tabIndex?: number;
	/** Keeps the tooltip alive while the pointer travels into it, for tips with a link. */
	interactive?: boolean;
	className: string;
	style?: CSSProperties;
	children?: ReactNode;
}) {
	return (
		<TooltipPrimitive.Provider delay={0} closeDelay={0}>
			<TooltipPrimitive.Root disableHoverablePopup={!interactive}>
				<TooltipPrimitive.Trigger
					render={
						<button
							type="button"
							aria-label={label}
							tabIndex={tabIndex}
							className={`w-full cursor-default ${className}`}
							style={style}
						/>
					}
				>
					{children}
				</TooltipPrimitive.Trigger>
				<TooltipPrimitive.Portal>
					<TooltipPrimitive.Positioner side="top" sideOffset={6} collisionPadding={8} className="isolate z-50">
						<TooltipPrimitive.Popup
							style={{ width }}
							className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-xs text-zinc-950 shadow-xl"
						>
							{tip}
						</TooltipPrimitive.Popup>
					</TooltipPrimitive.Positioner>
				</TooltipPrimitive.Portal>
			</TooltipPrimitive.Root>
		</TooltipPrimitive.Provider>
	);
}

function TipRule() {
	return <div className="my-2 border-t border-zinc-100" />;
}

function TipHeader({ title, subtitle }: { title: string; subtitle: string }) {
	return (
		<>
			<div className="font-medium">{title}</div>
			<div className="text-[11px] text-zinc-500">{subtitle}</div>
			<TipRule />
		</>
	);
}

function formatStat(value: number) {
	return value.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

interface Metric {
	key: keyof NonNullable<RunStats["metrics"]>;
	label: string;
	/** Only where the grid label's unit would be redundant next to the value. */
	inlineLabel?: string;
	color: string;
	of: (entry: StatusEntry) => number;
	format: (value: number) => string;
	/** Inline values carry their unit; the stat grids stay bare so columns line up. */
	formatInline?: (value: number) => string;
}

// The per-run measurements, in the order every stat readout on the page uses.
const METRICS: Metric[] = [
	{
		key: "latency",
		label: "Latency",
		color: "hsl(221, 83%, 53%)",
		of: (e) => e.latency,
		format: (v) => formatLatency(Math.round(v)),
	},
	{
		key: "citations",
		label: "Citations",
		color: "hsl(262, 83%, 58%)",
		of: (e) => e.citations,
		format: formatStat,
	},
	{
		key: "webQueries",
		label: "Web queries",
		color: "hsl(174, 72%, 40%)",
		of: (e) => e.webQueries,
		format: formatStat,
	},
	{
		key: "textLength",
		label: "Text (chars)",
		inlineLabel: "Text",
		color: "hsl(38, 92%, 50%)",
		of: (e) => e.textLength,
		format: formatStat,
		formatInline: (v) => `${formatStat(v)} chars`,
	},
	{
		key: "retries",
		label: "Retries",
		color: "hsl(0, 84%, 60%)",
		of: (e) => e.retries,
		format: formatStat,
	},
];

const STAT_COLUMNS: { label: string; of: (stats: MetricStats) => number }[] = [
	{ label: "Min", of: (s) => s.min },
	{ label: "Avg", of: (s) => s.avg },
	{ label: "Median", of: (s) => s.median },
	{ label: "Max", of: (s) => s.max },
];

// ─── Components ───────────────────────────────────────────────────────────

function UptimeBadge({ entries }: { entries: StatusEntry[] }) {
	if (entries.length === 0) return <Badge variant="outline">No data</Badge>;
	const latest = entries[entries.length - 1];
	if (latest.status === "fail") return <Badge className="bg-red-600 text-white">Failing</Badge>;
	return <Badge className="bg-green-600 text-white">Operational</Badge>;
}

function formatRunTime(ts: string) {
	return new Date(ts).toLocaleString(undefined, {
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	});
}

// Everything measured for one run. Unlike the aggregate tips these numbers stand
// for a failing run too — a zero there is what that run actually returned.
function RunTip({ entry }: { entry: StatusEntry }) {
	return (
		<>
			<TipHeader title={formatRunTime(entry.ts)} subtitle={entry.status === "fail" ? "Failed" : "Operational"} />
			<div className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-0.5">
				{METRICS.map((metric) => (
					<Fragment key={metric.key}>
						<div className="text-zinc-600">{metric.label}</div>
						<div className="text-right font-mono tabular-nums">{metric.format(metric.of(entry))}</div>
					</Fragment>
				))}
			</div>
			{entry.status === "fail" && entry.error && (
				<>
					<TipRule />
					<div className="text-red-500">{entry.error.slice(0, 160)}</div>
				</>
			)}
		</>
	);
}

function UptimeBar({ entries }: { entries: StatusEntry[] }) {
	const deduped = dedupeEntries(entries);
	if (deduped.length === 0) return null;

	// One square per run, oldest to newest, colored by that run's status. A
	// manual re-run just appends another square; a missed run leaves no gap.
	return (
		<div className="flex gap-0.5">
			{deduped.map((entry) => (
				<HoverTip
					key={entry.ts}
					tip={<RunTip entry={entry} />}
					width={RUN_TIP_WIDTH}
					label={`${formatRunTime(entry.ts)} — ${entry.status === "fail" ? "failed" : "operational"}`}
					tabIndex={-1}
					className={`h-6 flex-1 rounded-sm ${entry.status === "fail" ? "bg-red-500" : "bg-green-500"}`}
				/>
			))}
		</div>
	);
}

const LATENCY_COLORS = [
	"hsl(221, 83%, 53%)",
	"hsl(142, 71%, 45%)",
	"hsl(38, 92%, 50%)",
	"hsl(0, 84%, 60%)",
	"hsl(262, 83%, 58%)",
	"hsl(174, 72%, 40%)",
	"hsl(330, 81%, 60%)",
	"hsl(200, 98%, 39%)",
	"hsl(47, 95%, 53%)",
	"hsl(15, 75%, 55%)",
];

type SeriesMeta = Record<string, { modelLabel: string; providerLabel: string }>;

/** Median smooths the outliers within a bucket. */
function latencyBucketRow(ts: number, values: Record<string, number[]>): Record<string, any> {
	const row: Record<string, any> = {
		time: new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric", hour: "numeric" }),
	};
	for (const [name, latencies] of Object.entries(values)) {
		latencies.sort((a, b) => a - b);
		row[name] = latencies[Math.floor(latencies.length / 2)];
	}
	return row;
}

/** All targets merged into one series, bucketed by ~6 hours over the last 7 days. */
function buildLatencySeries(data: TargetStatus[]) {
	const seriesMeta: SeriesMeta = {};
	const targetNames = data.map((d) => {
		const { model, provider } = parseTarget(d.target);
		const name = `${formatModel(model)} (${formatProvider(provider)})`;
		seriesMeta[name] ??= { modelLabel: formatModel(model), providerLabel: formatProvider(provider) };
		return name;
	});

	const bucketMs = 6 * 60 * 60 * 1000;
	const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
	const bucketMap: Record<number, Record<string, number[]>> = {};

	data.forEach((target, i) => {
		for (const entry of dedupeEntries(target.entries)) {
			if (entry.status !== "pass") continue;
			const t = new Date(entry.ts).getTime();
			if (t < sevenDaysAgo) continue;
			const bucket = Math.floor(t / bucketMs) * bucketMs;
			bucketMap[bucket] ??= {};
			bucketMap[bucket][targetNames[i]] ??= [];
			bucketMap[bucket][targetNames[i]].push(entry.latency);
		}
	});

	const chartData = Object.entries(bucketMap)
		.sort(([a], [b]) => Number(a) - Number(b))
		.map(([ts, values]) => latencyBucketRow(Number(ts), values));

	return { chartData, targetNames, seriesMeta };
}

/** Groups the hovered bucket by model; within each model, providers are listed
 *  fastest-first. Model groups follow the same order as the page's sections
 *  (alphabetical). */
function LatencyTooltip({
	active,
	payload,
	label,
	seriesMeta,
}: {
	active?: boolean;
	payload?: any[];
	label?: string;
	seriesMeta: SeriesMeta;
}) {
	if (!active || !payload?.length) return null;

	const groups: Record<string, { providerLabel: string; color: string; value: number }[]> = {};
	for (const item of payload) {
		if (item.value == null) continue;
		const meta = seriesMeta[item.name] ?? { modelLabel: item.name, providerLabel: item.name };
		groups[meta.modelLabel] ??= [];
		groups[meta.modelLabel].push({ providerLabel: meta.providerLabel, color: item.color, value: item.value as number });
	}

	const ordered = Object.entries(groups)
		.map(([modelLabel, rows]) => ({ modelLabel, rows: rows.sort((a, b) => a.value - b.value) }))
		.sort((a, b) => a.modelLabel.localeCompare(b.modelLabel));
	if (ordered.length === 0) return null;

	return (
		<div className="border-border/50 bg-background min-w-[11rem] rounded-lg border px-2.5 py-1.5 text-xs shadow-xl">
			<div className="font-medium mb-1.5">{label}</div>
			<div className="grid gap-2">
				{ordered.map((group) => (
					<div key={group.modelLabel}>
						<div className="mb-0.5 text-[10px] font-medium uppercase tracking-wide text-zinc-400">
							{group.modelLabel}
						</div>
						<div className="grid gap-1">
							{group.rows.map((row) => (
								<div key={row.providerLabel} className="flex items-center gap-2">
									<div className="size-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: row.color }} />
									<span className="flex-1 text-zinc-600">{row.providerLabel}</span>
									<span className="font-mono font-medium tabular-nums">{formatLatency(row.value)}</span>
								</div>
							))}
						</div>
					</div>
				))}
			</div>
		</div>
	);
}

function LatencyChart({ data }: { data: TargetStatus[] }) {
	const { chartData, targetNames, seriesMeta } = buildLatencySeries(data);

	if (chartData.length === 0) {
		return <div className="py-12 text-center text-sm text-zinc-600">No latency data for the current selection.</div>;
	}

	const uniqueNames = [...new Set(targetNames)];
	const config: ChartConfig = Object.fromEntries(
		uniqueNames.map((name, i) => [name, { label: name, color: LATENCY_COLORS[i % LATENCY_COLORS.length] }]),
	);

	return (
		<ChartContainer config={config} className="h-[400px] w-full">
			<LineChart data={chartData}>
				<CartesianGrid strokeDasharray="3 3" />
				<XAxis dataKey="time" tick={{ fontSize: 11 }} />
				<YAxis
					tick={{ fontSize: 11 }}
					tickFormatter={(v) => formatLatency(v)}
					label={{ value: "Latency", angle: -90, position: "insideLeft", style: { fontSize: 12 } }}
				/>
				<ChartTooltip content={(props: any) => <LatencyTooltip {...props} seriesMeta={seriesMeta} />} />
				{uniqueNames.map((name, i) => (
					<Line
						key={name}
						type="monotone"
						dataKey={name}
						stroke={LATENCY_COLORS[i % LATENCY_COLORS.length]}
						strokeWidth={2}
						dot={false}
						connectNulls
					/>
				))}
			</LineChart>
		</ChartContainer>
	);
}

// One metric under the full breakdown: the 7-day average on the pill, with its
// spread and its run-by-run trend on hover.
function StatWithSparkline({
	metric,
	stats,
	entries,
}: {
	metric: Metric;
	stats: MetricStats | null;
	entries: StatusEntry[];
}) {
	const inlineLabel = metric.inlineLabel ?? metric.label;
	const formatInline = metric.formatInline ?? metric.format;
	const value = stats ? formatInline(stats.avg) : "—";
	const sparkData = entries.map(metric.of);
	const timestamps = entries.map((e) => e.ts);

	if (!stats || sparkData.length === 0) {
		return (
			<span>
				{inlineLabel}: {value}
			</span>
		);
	}

	const isInteger = sparkData.every((v) => Number.isInteger(v));

	// For a single data point, pad with a synthetic earlier point to create a dotted line
	let chartData: { ts: string; v: number; synthetic?: boolean }[];
	if (sparkData.length === 1) {
		const realTs = timestamps[0];
		const syntheticTs = new Date(new Date(realTs).getTime() - 24 * 60 * 60 * 1000).toISOString();
		chartData = [
			{ ts: syntheticTs, v: sparkData[0], synthetic: true },
			{ ts: realTs, v: sparkData[0] },
		];
	} else {
		chartData = sparkData.map((v, i) => ({ ts: timestamps[i], v }));
	}

	// Y-axis: representative range with some padding
	const vals = sparkData;
	const min = Math.min(...vals);
	const max = Math.max(...vals);
	const padding = max === min ? Math.max(1, max * 0.2) : (max - min) * 0.1;
	const yMin = Math.max(0, min - padding);
	const yMax = max + padding;

	return (
		<TooltipPrimitive.Provider delay={0} closeDelay={0}>
			<TooltipPrimitive.Root disableHoverablePopup>
				<TooltipPrimitive.Trigger
					render={
						<button
							type="button"
							className="cursor-default underline decoration-dotted underline-offset-2 opacity-70 hover:opacity-100 transition-opacity"
						/>
					}
				>
					{inlineLabel}: {value}
				</TooltipPrimitive.Trigger>
				<TooltipPrimitive.Portal>
					<TooltipPrimitive.Positioner side="top" sideOffset={6} collisionPadding={8} className="isolate z-50">
						<TooltipPrimitive.Popup className="rounded-md border border-zinc-200 bg-white px-2 pt-2 pb-1 text-xs text-zinc-950 shadow-lg">
							<div className="px-1 font-medium">{metric.label}</div>
							{/* The pill shows the average, so the tooltip names all four rather than repeating one. */}
							<div className="mt-0.5 grid grid-cols-2 gap-x-3 px-1 text-[11px] text-zinc-500">
								{STAT_COLUMNS.map((column) => (
									<div key={column.label} className="flex justify-between gap-2">
										<span>{column.label.toLowerCase()}</span>
										<span className="font-mono tabular-nums text-zinc-600">{metric.format(column.of(stats))}</span>
									</div>
								))}
							</div>
							<div className="mt-1" style={{ width: 220, height: 90 }}>
								<ResponsiveContainer width="100%" height="100%">
									<LineChart data={chartData} margin={{ top: 4, right: 30, bottom: 2, left: 4 }}>
										<CartesianGrid strokeDasharray="3 3" vertical={false} />
										<XAxis
											dataKey="ts"
											ticks={[chartData[0].ts, chartData[chartData.length - 1].ts]}
											interval={0}
											tick={(props: any) => {
												const { x, y, payload } = props;
												const d = new Date(payload.value);
												const date = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
												const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
												return (
													<g transform={`translate(${x},${y})`}>
														<text
															x={0}
															y={0}
															dy={11}
															textAnchor="middle"
															fontSize={10}
															fill="currentColor"
															className="fill-muted-foreground"
														>
															{date}
														</text>
														<text
															x={0}
															y={0}
															dy={22}
															textAnchor="middle"
															fontSize={9}
															fill="currentColor"
															className="fill-muted-foreground"
														>
															{time}
														</text>
													</g>
												);
											}}
											height={32}
										/>
										<YAxis
											tick={{ fontSize: 9 }}
											tickFormatter={metric.format}
											width={40}
											domain={[isInteger ? Math.floor(yMin) : yMin, isInteger ? Math.ceil(yMax) : yMax]}
											allowDecimals={!isInteger}
										/>
										<Line
											type="monotone"
											dataKey="v"
											stroke={metric.color}
											strokeWidth={1.5}
											dot={sparkData.length <= 3}
											connectNulls
											isAnimationActive={false}
											strokeDasharray={sparkData.length === 1 ? "4 3" : undefined}
										/>
									</LineChart>
								</ResponsiveContainer>
							</div>
						</TooltipPrimitive.Popup>
					</TooltipPrimitive.Positioner>
				</TooltipPrimitive.Portal>
			</TooltipPrimitive.Root>
		</TooltipPrimitive.Provider>
	);
}

function ProviderName({
	provider,
	className,
	children,
}: {
	provider: string;
	className?: string;
	children: ReactNode;
}) {
	const href = providerAffiliateUrl(provider);
	if (!href) return <span className={className}>{children}</span>;
	return (
		<a
			href={href}
			target="_blank"
			rel="sponsored nofollow noopener noreferrer"
			className={`${className ?? ""} underline decoration-zinc-300 underline-offset-2 hover:decoration-current`}
		>
			{children}
		</a>
	);
}

function RetiredNotice({
	label = "Login-walled.",
	reason,
	compact,
	moved,
}: {
	label?: string;
	reason: string;
	compact?: boolean;
	moved?: boolean;
}) {
	const Icon = moved ? ArrowRight : Tombstone;
	return (
		<span
			className={`flex items-center gap-2 rounded-sm bg-zinc-100 text-left text-zinc-500 ${compact ? "h-9 justify-center px-3 text-[11px]" : "px-3 py-2.5 text-xs"}`}
		>
			<Icon className="size-4 shrink-0 text-zinc-400" aria-hidden />
			<span className={compact ? "truncate" : undefined}>
				<span className="font-medium text-zinc-600">{label}</span>{" "}
				{compact ? "Scrapers can no longer reach it." : reason}
			</span>
		</span>
	);
}

function ProviderTitle({ provider, rest }: { provider: string; rest: string }) {
	return (
		<div>
			<ProviderName provider={provider} className="font-medium text-zinc-950">
				{formatProvider(provider)}
			</ProviderName>
			{rest && (
				<span className="text-zinc-500">
					{" "}
					(
					{["openrouter", "openai-api", "anthropic-api", "mistral-api", "zai-api", "gemini-api", "greenpt"].includes(
						provider,
					)
						? rest
						: rest.replaceAll("online", "web search")}
					)
				</span>
			)}
		</div>
	);
}

function ProviderRow({ data }: { data: TargetStatus }) {
	const { provider, rest } = parseTarget(data.target);
	const notice = retiredTargetNotice(data.target);
	if (notice) {
		return (
			<div className="space-y-2 rounded-md border border-zinc-200 bg-zinc-50 p-4">
				<ProviderTitle provider={provider} rest={rest} />
				<RetiredNotice label={notice.label} reason={notice.reason} moved={notice.kind === "moved"} />
			</div>
		);
	}
	return <LiveProviderRow data={data} />;
}

function LiveProviderRow({ data }: { data: TargetStatus }) {
	const { provider, rest } = parseTarget(data.target);
	const deduped = dedupeEntries(data.entries);
	const latest = getLatest(deduped);
	const uptime = passRate([data]);
	const stats = runStats([data]);

	// Averages and sparklines cover the passing runs, the same set the matrix
	// tooltips summarize: a failed run's latency is time-to-error and its
	// citations and text are zero, which would drag every average down.
	const passing = deduped.filter((e) => e.status === "pass");

	return (
		<div className="space-y-2 rounded-md border border-zinc-200 bg-white p-4">
			<div className="flex items-center justify-between">
				<ProviderTitle provider={provider} rest={rest} />
				<UptimeBadge entries={deduped} />
			</div>
			<UptimeBar entries={deduped} />
			<div className="flex flex-wrap gap-4 text-xs text-zinc-600">
				{latest && (
					<>
						<span>Success: {uptime !== null ? `${uptime.toFixed(1)}%` : "—"}</span>
						{METRICS.map((metric) => (
							<StatWithSparkline
								key={metric.key}
								metric={metric}
								stats={stats.metrics?.[metric.key] ?? null}
								entries={passing}
							/>
						))}
					</>
				)}
				{!latest && <span>No data yet</span>}
			</div>
			{latest?.error && <div className="text-xs text-red-500">Error: {latest.error.slice(0, 120)}</div>}
		</div>
	);
}

// ─── Page ─────────────────────────────────────────────────────────────────

function filterPillClass(active: boolean) {
	return `rounded-full border px-2.5 py-1 text-xs transition-colors ${
		active ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
	}`;
}

function FilterRow({
	label,
	options,
	selected,
	onToggle,
	onClear,
}: {
	label: string;
	options: { value: string; label: string }[];
	selected: Set<string>;
	onToggle: (value: string) => void;
	onClear: () => void;
}) {
	return (
		<div className="flex flex-wrap items-center gap-1">
			<span className="w-16 shrink-0 text-xs font-medium text-zinc-500">{label}</span>
			<button type="button" onClick={onClear} className={filterPillClass(selected.size === 0)}>
				All
			</button>
			{options.map((o) => (
				<button
					key={o.value}
					type="button"
					onClick={() => onToggle(o.value)}
					className={filterPillClass(selected.has(o.value))}
				>
					{o.label}
				</button>
			))}
		</div>
	);
}

// ─── At-a-glance matrix ───────────────────────────────────────────────────

function TipStats({ stats }: { stats: RunStats }) {
	const metrics = stats.metrics;
	if (!metrics)
		return (
			<div className="text-zinc-600">
				{stats.runs === 0 ? "Nothing has run here yet." : "No successful runs to summarize."}
			</div>
		);
	return (
		<div className="grid grid-cols-[1fr_auto_auto_auto_auto] items-baseline gap-x-2.5 gap-y-0.5">
			<div />
			{STAT_COLUMNS.map((column) => (
				<div key={column.label} className="text-right text-[10px] uppercase tracking-wide text-zinc-400">
					{column.label}
				</div>
			))}
			{METRICS.map((metric) => (
				<Fragment key={metric.key}>
					<div className="text-zinc-600">{metric.label}</div>
					{STAT_COLUMNS.map((column) => (
						<div key={column.label} className="text-right font-mono tabular-nums">
							{metric.format(column.of(metrics[metric.key]))}
						</div>
					))}
				</Fragment>
			))}
		</div>
	);
}

function plural(count: number, noun: string) {
	return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

// Shared by data cells and the aggregate row/column/overall cells — the only
// difference is how many targets get folded into one set of runs.
function StatsTip({ title, targets }: { title: string; targets: TargetStatus[] }) {
	const stats = runStats(targets);
	const rate = passRate(targets);
	const subtitle =
		rate === null
			? "No runs in the last 7 days"
			: [
					`${rate.toFixed(1)}% success`,
					plural(stats.runs, "run"),
					stats.targets > 1 ? plural(stats.targets, "target") : null,
					"7 days",
				]
					.filter(Boolean)
					.join(" · ");

	return (
		<>
			<TipHeader title={title} subtitle={subtitle} />
			<TipStats stats={stats} />
			{stats.metrics && stats.passed < stats.runs && (
				<>
					<TipRule />
					<div className="text-[11px] text-zinc-500">Stats cover the {plural(stats.passed, "run")} that passed.</div>
				</>
			)}
		</>
	);
}

function UnavailableTip({ model, provider }: { model: string; provider: string }) {
	return (
		<>
			<TipHeader title="Not available" subtitle={`${formatModel(model)} · ${PROVIDER_FILTER_LABELS[provider]}`} />
			<div className="text-zinc-600">{unavailableReason(model, provider)}</div>
		</>
	);
}

function UntrackedTip({ model, provider }: { model: string; provider: string }) {
	const modelLabel = formatModel(model);
	const providerLabel = PROVIDER_FILTER_LABELS[provider];
	const href = `https://github.com/elmohq/elmo/issues/new?title=${encodeURIComponent(
		`Track ${modelLabel} via ${providerLabel}`,
	)}`;
	return (
		<>
			<TipHeader title="Not supported yet" subtitle={`${modelLabel} · ${providerLabel}`} />
			<div className="text-zinc-600">
				Elmo could reach {modelLabel} through {providerPhrase(provider)}, but doesn't track it today.
			</div>
			<a
				href={href}
				target="_blank"
				rel={externalRel(href)}
				className="mt-2 inline-flex items-center gap-1 font-medium text-blue-600 underline underline-offset-2 hover:text-blue-700"
			>
				Request it on GitHub
				<ArrowUpRight className="size-3" />
			</a>
		</>
	);
}

function MatrixCellView({
	model,
	provider,
	cell,
	availability,
}: {
	model: string;
	provider: string;
	cell: MatrixCell | null;
	availability: CellAvailability;
}) {
	if (!cell) {
		if (availability === "unavailable") {
			return (
				<HoverTip
					tip={<UnavailableTip model={model} provider={provider} />}
					className="flex h-9 items-center justify-center rounded-sm bg-zinc-50 text-[10px] font-medium text-zinc-300"
					style={{ backgroundImage: HATCH_BG }}
				>
					N/A
				</HoverTip>
			);
		}
		return (
			<HoverTip
				interactive
				tip={<UntrackedTip model={model} provider={provider} />}
				className="flex h-9 items-center justify-center rounded-sm bg-zinc-50 text-zinc-300"
			>
				·
			</HoverTip>
		);
	}
	const tier = rateTier(cell.rate);
	return (
		<HoverTip
			tip={<StatsTip title={`${formatModel(model)} · ${PROVIDER_FILTER_LABELS[provider]}`} targets={cell.targets} />}
			className={`flex h-9 items-center justify-center rounded-sm text-xs font-medium tabular-nums ${TIER_CELL[tier]} ${
				cell.down ? "ring-2 ring-inset ring-red-500" : ""
			}`}
		>
			{cell.rate === null ? "—" : `${Math.round(cell.rate)}%`}
		</HoverTip>
	);
}

// Row / column / overall health cells: one shade darker than data cells, with
// the overall corner solid.
function MatrixSummaryCell({ title, targets, solid }: { title: string; targets: TargetStatus[]; solid?: boolean }) {
	const rate = passRate(targets);
	const tier = rateTier(rate);
	return (
		<HoverTip
			tip={<StatsTip title={title} targets={targets} />}
			className={`flex h-9 items-center justify-center rounded-sm text-xs font-semibold tabular-nums ${
				solid ? TIER_SOLID[tier] : TIER_CELL_AVG[tier]
			}`}
		>
			{rate === null ? "—" : `${Math.round(rate)}%`}
		</HoverTip>
	);
}

function StatusMatrix({ data }: { data: TargetStatus[] }) {
	const matrix = buildStatusMatrix(data);
	if (matrix.models.length === 0 || matrix.providers.length === 0) return null;

	// Columns split into two groups — Model APIs and AI Search Scrapers — with a
	// gap between them. matrix.providers is already in PROVIDER_FILTER_ORDER, so
	// the Model API categories sort ahead of the scrapers.
	const apiProviders = matrix.providers.filter((p) => MODEL_API_CATEGORIES.includes(p));
	const scraperProviders = matrix.providers.filter((p) => !MODEL_API_CATEGORIES.includes(p));
	const grouped = apiProviders.length > 0 && scraperProviders.length > 0;

	// A narrow spacer track sets the aggregate-health band (right column and
	// bottom row) apart from the per-target cells — the darker shading and the
	// solid corner then carry it without needing a label. When grouped, a wider
	// track separates the two column groups.
	const gridColumns = grouped
		? `minmax(112px, 1.4fr) repeat(${apiProviders.length}, minmax(52px, 1fr)) 16px repeat(${scraperProviders.length}, minmax(52px, 1fr)) 10px minmax(60px, 0.9fr)`
		: `minmax(112px, 1.4fr) repeat(${matrix.providers.length}, minmax(52px, 1fr)) 10px minmax(60px, 0.9fr)`;

	// Model API columns, an optional group gap, then scraper columns — the cell
	// order every row of the grid follows.
	const renderProviderCells = (render: (p: string) => ReactNode) => (
		<>
			{apiProviders.map(render)}
			{grouped && <div />}
			{scraperProviders.map(render)}
		</>
	);

	return (
		<Card className="mb-8">
			<CardHeader className="flex flex-row flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<CardTitle>LLM Provider Status</CardTitle>
				<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
					<span className="flex items-center gap-1.5">
						<span className="size-3 rounded-sm bg-green-100" />
						≥99%
					</span>
					<span className="flex items-center gap-1.5">
						<span className="size-3 rounded-sm bg-amber-100" />
						≥90%
					</span>
					<span className="flex items-center gap-1.5">
						<span className="size-3 rounded-sm bg-red-100" />
						&lt;90%
					</span>
					<span className="flex items-center gap-1.5">
						<span className="size-3 rounded-sm ring-2 ring-inset ring-red-500" />
						last check failed
					</span>
					<span className="flex items-center gap-1.5">
						<span className="flex size-3 items-center justify-center rounded-sm bg-zinc-100 text-[9px] leading-none text-zinc-400">
							·
						</span>
						not tracked
					</span>
					<span className="flex items-center gap-1.5">
						<span className="size-3 rounded-sm bg-zinc-100" style={{ backgroundImage: HATCH_BG }} />
						not available
					</span>
					<span className="flex items-center gap-1.5">
						<Tombstone className="size-3 text-zinc-400" aria-hidden />
						login-walled
					</span>
				</div>
			</CardHeader>
			<CardContent>
				<div className="overflow-x-auto">
					<div className="grid min-w-[640px] gap-1" style={{ gridTemplateColumns: gridColumns }}>
						{grouped && (
							<>
								<div />
								<div
									className="border-b border-zinc-200 px-1 pb-1 text-center text-[10px] font-semibold uppercase tracking-wide text-zinc-400"
									style={{ gridColumn: `span ${apiProviders.length}` }}
								>
									Model APIs
								</div>
								<div />
								<div
									className="border-b border-zinc-200 px-1 pb-1 text-center text-[10px] font-semibold uppercase tracking-wide text-zinc-400"
									style={{ gridColumn: `span ${scraperProviders.length}` }}
								>
									AI Search Scrapers
								</div>
								<div />
								<div />
							</>
						)}
						<div />
						{renderProviderCells((p) => (
							<div key={p} className="px-1 pb-1 text-center text-[11px] font-medium text-zinc-500">
								<ProviderName provider={p}>{providerColumnLabel(p, grouped)}</ProviderName>
							</div>
						))}
						<div />
						<div />
						{matrix.models.map((model) => {
							const cellView = (p: string) => (
								<MatrixCellView
									key={p}
									model={model}
									provider={p}
									cell={matrix.cell(model, p)}
									availability={matrix.availability(model, p)}
								/>
							);
							const retiredReason = retiredSurfaceReason(model);
							return (
								<Fragment key={model}>
									<div className="flex items-center pr-2 text-sm font-medium text-zinc-700">{formatModel(model)}</div>
									{retiredReason ? (
										<>
											{apiProviders.map(cellView)}
											{grouped && <div />}
											<div style={{ gridColumn: `span ${scraperProviders.length}` }}>
												<HoverTip
													tip={
														<>
															<TipHeader
																title="No Longer Available"
																subtitle={`${formatModel(model)} · AI Search Scrapers`}
															/>
															<div className="text-zinc-600">{retiredReason}</div>
														</>
													}
													className="block"
												>
													<RetiredNotice reason={retiredReason} compact />
												</HoverTip>
											</div>
										</>
									) : (
										renderProviderCells(cellView)
									)}
									<div />
									<MatrixSummaryCell
										title={`${formatModel(model)} · All Providers`}
										targets={matrix.rowTargets(model)}
									/>
								</Fragment>
							);
						})}
						<div className="col-span-full h-2" />
						<div />
						{renderProviderCells((p) => (
							<MatrixSummaryCell
								key={p}
								title={`${PROVIDER_FILTER_LABELS[p]} · All Models`}
								targets={matrix.colTargets(p)}
							/>
						))}
						<div />
						<MatrixSummaryCell title="All Models and Providers" targets={matrix.liveTargets} solid />
					</div>
				</div>
			</CardContent>
		</Card>
	);
}

function StatusPage() {
	const data = Route.useLoaderData();
	const [selectedProviders, setSelectedProviders] = useState<Set<string>>(new Set());
	const [selectedModels, setSelectedModels] = useState<Set<string>>(new Set());

	const toggleProvider = (value: string) =>
		setSelectedProviders((prev) => {
			const next = new Set(prev);
			if (next.has(value)) next.delete(value);
			else next.add(value);
			return next;
		});
	const toggleModel = (value: string) =>
		setSelectedModels((prev) => {
			const next = new Set(prev);
			if (next.has(value)) next.delete(value);
			else next.add(value);
			return next;
		});

	const providerOptions = PROVIDER_FILTER_ORDER.filter((c) =>
		data.some((d) => {
			const { model, provider, version } = parseTarget(d.target);
			return providerCategory(provider, model, version) === c;
		}),
	).map((c) => ({ value: c, label: PROVIDER_FILTER_LABELS[c] ?? c }));
	const modelOptions = [...new Set(data.map((d) => parseTarget(d.target).model))]
		.sort((a, b) => formatModel(a).localeCompare(formatModel(b)))
		.map((m) => ({ value: m, label: formatModel(m) }));

	const filteredData = data.filter((d) => {
		const { model, provider, version } = parseTarget(d.target);
		const providerOk =
			selectedProviders.size === 0 || selectedProviders.has(providerCategory(provider, model, version));
		const modelOk = selectedModels.size === 0 || selectedModels.has(model);
		return providerOk && modelOk;
	});

	const groups = groupByModel(filteredData);

	return (
		<div className="min-h-screen">
			<Navbar />
			<main className="mx-auto max-w-6xl px-4 py-10 md:px-6">
				<div className="mb-8">
					<h1 className="font-heading text-3xl text-zinc-950 md:text-4xl">Provider Status</h1>
					<p className="mt-2 text-zinc-600">
						Status of the third-party AI providers and scraping services Elmo uses to track your brand's visibility and
						citations. Tests run automatically 4 times per day. Latencies shown are for individual prompt evaluations;
						batches can vary significantly.
					</p>
				</div>

				{/* Elmo Cloud status pointer */}
				<div className="mb-8 flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-600">
					<span>Looking for Elmo Cloud's status?</span>
					<a
						href="https://status.elmohq.com/"
						target="_blank"
						rel={externalRel("https://status.elmohq.com/")}
						className="font-medium text-blue-600 underline underline-offset-2 hover:text-blue-700"
					>
						status.elmohq.com
					</a>
				</div>

				{/* At-a-glance matrix — all providers, independent of the filters below */}
				<StatusMatrix data={data} />

				{/* Full breakdown — a titled rule separates the detail from the overview */}
				<div className="mt-4 mb-6 border-t border-zinc-200 pt-10">
					<h2 className="font-heading text-2xl text-zinc-950">Full breakdown</h2>
					<p className="mt-1 text-sm text-zinc-600">
						Filter to a provider or model. Every target shows its 7-day averages — hover a stat for its spread and
						trend, or a run for everything that run measured.
					</p>
				</div>

				{/* Filters scope the per-provider detail and latency chart below */}
				<div className="mb-8 space-y-2">
					<FilterRow
						label="Provider"
						options={providerOptions}
						selected={selectedProviders}
						onToggle={toggleProvider}
						onClear={() => setSelectedProviders(new Set())}
					/>
					<FilterRow
						label="Model"
						options={modelOptions}
						selected={selectedModels}
						onToggle={toggleModel}
						onClear={() => setSelectedModels(new Set())}
					/>
				</div>

				{/* Provider status rows grouped by model */}
				{filteredData.length === 0 && (
					<p className="rounded-md border border-zinc-200 bg-white p-4 text-sm text-zinc-500">
						No providers match the selected filters.
					</p>
				)}
				<div className="space-y-8">
					{Object.entries(groups)
						.sort(([a], [b]) => a.localeCompare(b))
						.map(([model, targets]) => (
							<div key={model}>
								<h2 className="mb-3 text-lg font-semibold text-zinc-950">{formatModel(model)}</h2>
								<div className="space-y-2">
									{targets.map((t) => (
										<ProviderRow key={t.target} data={t} />
									))}
								</div>
							</div>
						))}
				</div>

				{/* Latency chart */}
				<Card className="mt-10">
					<CardHeader>
						<CardTitle>Evaluation Latency</CardTitle>
					</CardHeader>
					<CardContent>
						<LatencyChart data={filteredData} />
					</CardContent>
				</Card>

				<p className="mt-8 text-center text-xs text-zinc-500">
					Provider tests run every 6 hours via GitHub Actions. Each test sends a real query and validates the response.
				</p>
			</main>
			<Footer />
		</div>
	);
}
