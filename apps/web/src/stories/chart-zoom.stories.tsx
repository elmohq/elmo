import type { Meta } from "@storybook/react";
import { DEFAULT_CHART_COLORS } from "@workspace/config/constants";
import type { Competitor } from "@workspace/lib/db/schema";
import { expect, fireEvent, fn, waitFor, within } from "storybook/test";
import { BaseChart } from "@/components/base-chart";
import { CompanyTrendChart } from "@/components/company-trend-chart";
import { bucketDates } from "@/lib/chart-buckets";
import { generateDateRange } from "@/lib/chart-utils";

const LOOKBACK = "2026-04-02..2026-06-30";
const DAYS = generateDateRange(new Date("2026-04-02"), new Date("2026-06-30"));
const WEEKS = bucketDates(DAYS);
const BRAND = { id: "brand-1", name: "Acme Corp" };
const COMPETITORS = [{ id: "comp-1", name: "Globex" }] as Competitor[];

const onSelectRange = fn();

export default { title: "Chart Zoom", beforeEach: () => void onSelectRange.mockClear() } satisfies Meta;

const surfaceOf = async (canvasElement: HTMLElement) => {
	const frame = await within(canvasElement).findByTestId("chart");
	return waitFor(() => {
		const svg = [...frame.querySelectorAll("svg")].find((candidate) => candidate.getBoundingClientRect().width > 300);
		if (!svg) throw new Error("The chart has not been drawn yet");
		return svg;
	});
};

/** Presses at one fraction of the chart's width, moves to another, and releases outside the chart. */
async function drag(surface: SVGSVGElement, from: number, to: number, button = 0) {
	const { left, top, width, height } = surface.getBoundingClientRect();
	const at = (fraction: number) => ({ clientX: left + width * fraction, clientY: top + height / 2, button });
	fireEvent.mouseMove(surface, at(from));
	await new Promise((resolve) => setTimeout(resolve, 50));
	fireEvent.mouseDown(surface, at(from));
	fireEvent.mouseMove(surface, at((from + to) / 2));
	await new Promise((resolve) => setTimeout(resolve, 50));
	fireEvent.mouseMove(surface, at(to));
	await new Promise((resolve) => setTimeout(resolve, 50));
	fireEvent.mouseUp(document.body, { button });
}

async function selectsWholeWeeks({ canvasElement }: { canvasElement: HTMLElement }) {
	const surface = await surfaceOf(canvasElement);

	await drag(surface, 0.5, 0.5);
	await drag(surface, 0.5, 0.99, 2);
	await expect(onSelectRange).not.toHaveBeenCalled();

	await drag(surface, 0.5, 0.99);
	await waitFor(() => expect(onSelectRange).toHaveBeenCalledTimes(1));
	const [forward] = onSelectRange.mock.calls[0];
	await expect(forward.end).toBe("2026-06-30");
	await expect(WEEKS.map((week) => week.start)).toContain(forward.start);

	await drag(surface, 0.99, 0.5);
	await waitFor(() => expect(onSelectRange).toHaveBeenCalledTimes(2));
	await expect(onSelectRange.mock.calls[1][0]).toEqual(forward);
}

export const PromptVisibility = {
	render: () => (
		<div data-testid="chart" className="w-[800px] p-6">
			<BaseChart
				data={DAYS.map((date, i) => ({ date, [BRAND.id]: 50 + (i % 20), "comp-1": 30 + (i % 10) }))}
				lookback={LOOKBACK}
				brand={BRAND}
				competitors={COMPETITORS}
				chartColors={DEFAULT_CHART_COLORS}
				onSelectRange={onSelectRange}
			/>
		</div>
	),
	play: selectsWholeWeeks,
};

export const CompanyTrend = {
	render: () => (
		<div data-testid="chart" className="w-[800px] p-6">
			<CompanyTrendChart
				buckets={WEEKS}
				companies={[
					{
						name: "Acme Corp",
						isBrand: true,
						color: DEFAULT_CHART_COLORS[0],
						values: WEEKS.map((_, i) => 0.5 + i / 50),
					},
				]}
				format={(value) => `${Math.round(value * 100)}%`}
				onSelectRange={onSelectRange}
			/>
		</div>
	),
	play: selectsWholeWeeks,
};
