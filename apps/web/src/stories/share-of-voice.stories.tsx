import type { Meta, StoryObj } from "@storybook/react";
import { TooltipProvider } from "@workspace/ui/components/tooltip";
import type { ComponentType, ReactNode } from "react";
import { expect, within } from "storybook/test";
import { Route } from "@/routes/_authed/app/org/$org/brand/$brand/share-of-voice";

// The route file exports only `Route` (route files must, for code-splitting).
// Render its component via the route options — the mock exposes `options`.
const ShareOfVoicePage = (Route as unknown as { options: { component: ComponentType } }).options.component;

import { setMockLandscape, setMockShareOfVoice } from "./_mocks/server-analysis";
import { setMockBrand } from "./_mocks/use-brands";
import { mockLandscape, mockShareOfVoice } from "./analytics-fixtures";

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
	title: "Pages/Share of Voice",
	component: ShareOfVoicePage,
	parameters: { layout: "fullscreen" },
	decorators: [
		(Story) => {
			setMockBrand(onboardedBrand);
			setMockShareOfVoice(mockShareOfVoice);
			setMockLandscape(mockLandscape);
			return (
				<Shell>
					<Story />
				</Shell>
			);
		},
	],
} satisfies Meta<typeof ShareOfVoicePage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

const unmentionedShareOfVoice = {
	...mockShareOfVoice,
	brandShare: null,
	totalRuns: 24,
	entries: [{ name: "Acme", mentions: 0, share: 0, isBrand: true, prompts: 0 }],
};

const unmentionedLandscape = {
	...mockLandscape,
	companies: mockLandscape.companies.map((company) => ({
		...company,
		totals: { visibility: 0, share: null, sentiment: null, position: null },
		sentiments: { positive: 0, neutral: 0, negative: 0 },
		byModel: {},
		series: {
			visibility: mockLandscape.dates.map(() => 0),
			share: mockLandscape.dates.map(() => null),
			sentiment: mockLandscape.dates.map(() => null),
			position: mockLandscape.dates.map(() => null),
		},
	})),
};

export const NoMentions: Story = {
	decorators: [
		(Story) => {
			setMockShareOfVoice(unmentionedShareOfVoice);
			setMockLandscape(unmentionedLandscape);
			return <Story />;
		},
	],
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(await canvas.findByText(/none of the latest answers .* mention you or a competitor/i)).toBeVisible();
		await expect(await canvas.findByText(/no answers in this time range mention you or a competitor/i)).toBeVisible();
	},
};

export const MentionsOnlyInEarlierAnswers: Story = {
	decorators: [
		(Story) => {
			setMockShareOfVoice(unmentionedShareOfVoice);
			setMockLandscape(mockLandscape);
			return <Story />;
		},
	],
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(await canvas.findByText(/none of the latest answers .* mention you or a competitor/i)).toBeVisible();
		await expect(await canvas.findByText("HubSpot")).toBeVisible();
		await expect(canvas.queryByText(/no answers in this time range/i)).toBeNull();
	},
};
