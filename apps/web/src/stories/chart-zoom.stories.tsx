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

/** Presses at one fraction of the chart's width and releases at another before the browser can draw a frame. */
function drag(surface: SVGSVGElement, from: number, to: number, button = 0) {
	const { left, top, width, height } = surface.getBoundingClientRect();
	const at = (fraction: number) => ({ clientX: left + width * fraction, clientY: top + height / 2, button });
	fireEvent.mouseMove(surface, at(from));
	fireEvent.mouseDown(surface, at(from));
	fireEvent.mouseMove(surface, { ...at((from + to) / 2), buttons: 1 });
	fireEvent.mouseMove(surface, { ...at(to), buttons: 1 });
	fireEvent.mouseUp(surface, at(to));
	if (button === 0) fireEvent.click(surface, at(to));
}

async function selectsWholeWeeks({ canvasElement }: { canvasElement: HTMLElement }) {
	const surface = await surfaceOf(canvasElement);
	drag(surface, 0.5, 0.99, 2);
	await expect(onSelectRange).not.toHaveBeenCalled();

	drag(surface, 0.5, 1.5);
	await expect(onSelectRange).toHaveBeenCalledTimes(1);
	const [forward] = onSelectRange.mock.calls[0];
	await expect(forward.end).toBe("2026-06-30");
	await expect(WEEKS.map((week) => week.start)).toContain(forward.start);

	drag(surface, 1.5, 0.5);
	await expect(onSelectRange).toHaveBeenCalledTimes(2);
	await expect(onSelectRange.mock.calls[1][0]).toEqual(forward);

	// A finished drag stays finished: later movement and clicks select nothing more.
	await new Promise((resolve) => setTimeout(resolve, 100));
	fireEvent.mouseMove(surface, { clientX: 300, clientY: 100 });
	fireEvent.mouseUp(document.body);
	await expect(onSelectRange).toHaveBeenCalledTimes(2);
	await expect(canvasElement.querySelector("[data-sticky='true']")).toBeNull();

	// A release that never arrives ends the drag once the pointer moves with no button held.
	fireEvent.mouseDown(surface, { clientX: 300, clientY: 100 });
	fireEvent.mouseMove(surface, { clientX: 500, clientY: 100, buttons: 1 });
	fireEvent.mouseMove(surface, { clientX: 600, clientY: 100 });
	fireEvent.mouseUp(document.body, { clientX: 600, clientY: 100 });
	await expect(onSelectRange).toHaveBeenCalledTimes(2);

	const unsteadyClick = 4 / surface.getBoundingClientRect().width;
	for (let from = 0.4; from < 0.6; from += 0.01) drag(surface, from, from + unsteadyClick);
	await expect(onSelectRange).toHaveBeenCalledTimes(2);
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
