import type { Competitor } from "@workspace/lib/db/schema";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import { RUNS_KEY } from "@/lib/chart-buckets";
import {
	type ChartSubject,
	generateDateRange,
	latestVisibility,
	type ProcessedBatchChartDataPoint,
} from "@/lib/chart-utils";

export interface ProcessedChartData {
	chartData: Array<{
		date: string;
		[key: string]: number | string | null;
	}>;
	totalRuns: number;
	hasVisibilityData: boolean;
	lastBrandVisibility: number | null;
}

interface ChartDataContextValue {
	batchData: ProcessedBatchChartDataPoint[] | null;
	brand: ChartSubject | null;
	competitors: Competitor[];
	dateRange: string[];
	getChartDataForPrompt: (promptId: string) => ProcessedChartData | null;
	isLoading: boolean;
}

const ChartDataContext = createContext<ChartDataContextValue | null>(null);

interface ChartDataProviderProps {
	children: ReactNode;
	batchData: ProcessedBatchChartDataPoint[] | null;
	brand: ChartSubject | null;
	competitors: Competitor[];
	startDate: Date;
	endDate: Date;
	isLoading: boolean;
}

function addDays(a: ProcessedBatchChartDataPoint, b: ProcessedBatchChartDataPoint): ProcessedBatchChartDataPoint {
	const competitorCounts = { ...a.competitor_counts };
	for (const [name, count] of Object.entries(b.competitor_counts)) {
		competitorCounts[name] = (competitorCounts[name] ?? 0) + count;
	}
	return {
		...a,
		total_runs: Number(a.total_runs) + Number(b.total_runs),
		brand_mentioned_count: Number(a.brand_mentioned_count) + Number(b.brand_mentioned_count),
		competitor_counts: competitorCounts,
	};
}

export function ChartDataProvider({
	children,
	batchData,
	brand,
	competitors,
	startDate,
	endDate,
	isLoading,
}: ChartDataProviderProps) {
	const dateRange = useMemo(() => {
		return generateDateRange(startDate, endDate);
	}, [startDate, endDate]);

	const sortedCompetitors = useMemo(() => {
		return [...competitors].sort((a, b) => a.name.localeCompare(b.name));
	}, [competitors]);

	// Index batch data by prompt_id for O(1) lookup
	const dataByPrompt = useMemo(() => {
		if (!batchData) return new Map<string, ProcessedBatchChartDataPoint[]>();

		const map = new Map<string, ProcessedBatchChartDataPoint[]>();
		for (const point of batchData) {
			const existing = map.get(point.prompt_id) || [];
			existing.push(point);
			map.set(point.prompt_id, existing);
		}
		return map;
	}, [batchData]);

	const getChartDataForPrompt = useMemo(() => {
		return (promptId: string): ProcessedChartData | null => {
			if (!brand || !batchData) return null;

			const promptData = dataByPrompt.get(promptId) || [];

			const dailyStatsMap = new Map<string, ProcessedBatchChartDataPoint>();
			for (const stat of promptData) {
				const date = String(stat.date);
				const sameDay = dailyStatsMap.get(date);
				dailyStatsMap.set(date, sameDay ? addDays(sameDay, stat) : stat);
			}

			const chartData: Array<{ date: string; [key: string]: number | string | null }> = dateRange.map((date) => {
				const dayStat = dailyStatsMap.get(date);
				const totalRuns = dayStat ? Number(dayStat.total_runs) : 0;

				const dataPoint: { date: string; [key: string]: number | string | null } = { date };

				if (totalRuns === 0) {
					dataPoint[brand.id] = null;
					sortedCompetitors.forEach((competitor) => {
						dataPoint[competitor.id] = null;
					});
					return dataPoint;
				}

				dataPoint[RUNS_KEY] = totalRuns;
				const brandMentions = dayStat ? Number(dayStat.brand_mentioned_count) : 0;
				const brandVisibility = Math.round((brandMentions / totalRuns) * 100);
				dataPoint[brand.id] = brandVisibility;

				const competitorCounts = dayStat?.competitor_counts || {};
				sortedCompetitors.forEach((competitor) => {
					const competitorMentions = competitorCounts[competitor.name] || 0;
					const competitorVisibility = Math.round((competitorMentions / totalRuns) * 100);
					dataPoint[competitor.id] = competitorVisibility;
				});

				return dataPoint;
			});

			const totalRuns = promptData.reduce((sum, s) => sum + Number(s.total_runs), 0);

			const hasVisibilityData = chartData.some((dataPoint) => {
				const allIds = [brand.id, ...sortedCompetitors.map((c) => c.id)];
				return allIds.some((id) => {
					const visibility = dataPoint[id];
					return visibility !== null && visibility !== undefined && Number(visibility) > 0;
				});
			});

			const lastBrandVisibility = latestVisibility(chartData, brand.id);

			return {
				chartData,
				totalRuns,
				hasVisibilityData,
				lastBrandVisibility,
			};
		};
	}, [brand, batchData, dataByPrompt, dateRange, sortedCompetitors]);

	const value: ChartDataContextValue = {
		batchData,
		brand,
		competitors: sortedCompetitors,
		dateRange,
		getChartDataForPrompt,
		isLoading,
	};

	return <ChartDataContext.Provider value={value}>{children}</ChartDataContext.Provider>;
}

export function useOptionalChartDataContext() {
	return useContext(ChartDataContext);
}
