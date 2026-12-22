import type { Meta, StoryObj } from "@storybook/react";
import { TooltipProvider } from "@workspace/ui/components/tooltip";
import { type ComponentType, type ReactNode, useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { Route } from "@/routes/_authed/app/org/$org/brand/$brand/index";

// The route file exports only `Route` (route files must, for code-splitting).
// Render its component via the route options — the mock exposes `options`.
const DashboardPage = (Route as unknown as { options: { component: ComponentType } }).options.component;

import type { DashboardSummaryResponse } from "@/server/dashboard";
import { setMockLandscape, setMockShareOfVoice } from "./_mocks/server-analysis";
import { setMockDashboardSummary } from "./_mocks/server-dashboard";
import { setMockRouteContext, setMockSearch } from "./_mocks/tanstack-router";
import { setMockBrand } from "./_mocks/use-brands";
import { mockDashboardSummary, mockLandscape, mockShareOfVoice } from "./analytics-fixtures";

const onboardedBrand = {
	id: "brand-1",
	name: "Acme",
	website: "https://acme.com",
	onboarded: true,
	enabled: true,
	prompts: [{ id: "p1", value: "best crm", enabled: true }],
	effectiveModels: ["gpt-4o", "claude-3-5-sonnet", "gemini-1.5-pro"],
	delayOverrideHours: 24,
};

function Shell({ children }: { children: ReactNode }) {
	return (
		<TooltipProvider>
			<div className="bg-background text-foreground antialiased flex min-h-svh flex-col">
				<div className="flex flex-1 flex-col">
					<div className="@container/main flex flex-1 flex-col gap-2">
						<div className="flex flex-1 flex-col gap-4 p-4 md:gap-6 md:p-6">{children}</div>
					</div>
				</div>
			</div>
		</TooltipProvider>
	);
}

const meta = {
	title: "Pages/Overview",
	component: DashboardPage,
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => {
			setMockSearch({});
			setMockBrand(onboardedBrand);
			setMockRouteContext({ clientConfig: { defaultDelayHours: 24 } });
			setMockDashboardSummary(mockDashboardSummary);
			setMockShareOfVoice(mockShareOfVoice);
			setMockLandscape(mockLandscape);
			return (
				<Shell>
					<Story />
				</Shell>
			);
		},
	],
} satisfies Meta<typeof DashboardPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Without the mention judge there is no sentiment or position, so those cards show a dash. */
export const WithoutMentionJudge: Story = {
	decorators: [
		(Story) => {
			const empty = {
				value: null,
				change: null,
				series: mockDashboardSummary.cards.sentiment.series.map((p) => ({ ...p, value: null })),
			};
			setMockDashboardSummary({
				...mockDashboardSummary,
				cards: { ...mockDashboardSummary.cards, sentiment: empty, position: empty },
			});
			return <Story />;
		},
	],
};

/** A long field of competitors scrolls within the landscape rather than stretching the page. */
export const ManyCompetitors: Story = {
	decorators: [
		(Story) => {
			const [brand, ...competitors] = mockDashboardSummary.landscape.companies;
			const filler = Array.from({ length: 60 }, (_, i) => {
				const template = competitors[i % competitors.length];
				return { ...template, name: `${template.name} ${Math.floor(i / competitors.length) + 2}` };
			});
			setMockDashboardSummary({
				...mockDashboardSummary,
				landscape: { ...mockDashboardSummary.landscape, companies: [brand, ...competitors, ...filler] },
			});
			return <Story />;
		},
	],
};

const emptySummary: DashboardSummaryResponse = {
	...mockDashboardSummary,
	totalRuns: 0,
	hasHistory: false,
	lastUpdatedAt: null,
};

function overviewStory(args: {
	summary: Partial<DashboardSummaryResponse>;
	brand?: { trackingState?: string; promptCount?: number };
	search?: Record<string, unknown>;
	play: Story["play"];
}): Story {
	return {
		decorators: [
			(Story) => {
				setMockDashboardSummary({ ...emptySummary, ...args.summary });
				setMockBrand({ ...onboardedBrand, promptCount: 1, trackingState: "tracked", ...args.brand });
				setMockSearch(args.search ?? {});
				return <Story />;
			},
		],
		play: args.play,
	};
}

export const FirstRunPending: Story = overviewStory({
	summary: {},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(await canvas.findByRole("heading", { name: "Waiting for First Evaluation" })).toBeVisible();
		await expect(canvas.getByRole("button", { name: "Last 30 days" })).toBeVisible();
		await expect(canvas.queryByRole("alert")).toBeNull();
	},
});

export const FirstRunDelayed: Story = overviewStory({
	summary: { runsDelayed: true },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(await canvas.findByRole("alert")).toHaveTextContent("Evaluations Delayed");
		await expect(canvas.queryByRole("heading", { name: "Waiting for First Evaluation" })).toBeNull();
	},
});

/** Earlier results stay on screen under the warning. */
export const DelayedWithHistory: Story = overviewStory({
	summary: { ...mockDashboardSummary, runsDelayed: true },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(await canvas.findByRole("alert")).toHaveTextContent("Evaluations Delayed");
		await expect(canvas.queryByRole("heading", { name: "No Data Yet" })).toBeNull();
	},
});

export const EmptyDateRange: Story = overviewStory({
	summary: { hasHistory: true },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(await canvas.findByRole("heading", { name: "No Evaluations in This Date Range" })).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "View All Time" }));
		await expect(canvas.queryByRole("heading", { name: "No Evaluations in This Date Range" })).toBeNull();
	},
});

export const NoFilterMatches: Story = overviewStory({
	summary: {},
	search: { tags: "pricing" },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(await canvas.findByRole("heading", { name: "No Matching Evaluations" })).toBeVisible();
		await userEvent.click(canvas.getByRole("button", { name: "Clear Filters" }));
		await expect(canvas.queryByRole("heading", { name: "No Matching Evaluations" })).toBeNull();
	},
});

export const TrackingPaused: Story = overviewStory({
	summary: {},
	brand: { trackingState: "paused" },
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(await canvas.findByRole("heading", { name: "Tracking Paused" })).toBeVisible();
		await expect(canvas.getByRole("button", { name: "Billing" })).toBeVisible();
	},
});

function BrandSwitcher() {
	const [, rerender] = useState(0);
	return (
		<>
			<button
				type="button"
				onClick={() => {
					setMockBrand({ ...onboardedBrand, id: "brand-2", trackingState: "tracked" });
					setMockDashboardSummary(new Promise(() => {}) as unknown as DashboardSummaryResponse);
					rerender((n) => n + 1);
				}}
			>
				Switch Brand
			</button>
			<DashboardPage />
		</>
	);
}

/** One brand's warning never stands in for the next brand while that one loads. */
export const SwitchingFromDelayedBrand: Story = {
	...overviewStory({
		summary: { ...mockDashboardSummary, runsDelayed: true },
		play: async ({ canvasElement }) => {
			const canvas = within(canvasElement);
			await expect(await canvas.findByRole("alert")).toBeVisible();
			await userEvent.click(canvas.getByRole("button", { name: "Switch Brand" }));
			await expect(canvas.queryByRole("alert")).toBeNull();
		},
	}),
	render: () => <BrandSwitcher />,
};
