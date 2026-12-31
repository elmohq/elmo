import type { Meta, StoryObj } from "@storybook/react";
import { useQueryClient } from "@tanstack/react-query";
import { type ComponentType, type ReactNode, useState } from "react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { BrandDetail } from "@/components/admin/brand-detail";
import { SearchBox } from "@/components/admin/brand-filters";
import { DelayOverrideDialog } from "@/components/admin/delay-override-dialog";
import { Route } from "@/routes/_authed/admin/index";
import {
	runPromptNowFn,
	setMockAdminBrandDetail,
	setMockLastCheckAt,
	updateDelayOverrideFn,
} from "./_mocks/server-admin";

const meta = { title: "Pages/Admin" } satisfies Meta;

export default meta;

const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

const failingPrompt = (failures: number) => ({
	platformError: null,
	targetColumns: [
		{ key: "chatgpt", label: "ChatGPT" },
		{ key: "claude", label: "Claude" },
	],
	prompts: [
		{
			id: "prompt-1",
			value: "best running shoes",
			enabled: true,
			targets: {
				chatgpt: { lastRunAt: hoursFromNow(-30), isLate: true },
				claude: { lastRunAt: hoursFromNow(-1), isLate: false },
			},
			nextRun: { state: "scheduled" as const, at: hoursFromNow(1), failures },
		},
	],
});

function WithRefresh({ children }: { children: ReactNode }) {
	const queryClient = useQueryClient();
	return (
		<div className="p-8">
			<button type="button" onClick={() => queryClient.invalidateQueries()}>
				Refresh
			</button>
			{children}
		</div>
	);
}

export const RunNowAgainAfterAFailure: StoryObj = {
	render: () => {
		setMockAdminBrandDetail(failingPrompt(1));
		return (
			<WithRefresh>
				<BrandDetail brandId="brand-1" />
			</WithRefresh>
		);
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("button", { name: "Run Late Models" }));
		await expect(await canvas.findByRole("button", { name: "Queued" })).toBeDisabled();
		await expect(runPromptNowFn).toHaveBeenLastCalledWith({ data: { promptId: "prompt-1", targetKeys: ["chatgpt"] } });

		setMockAdminBrandDetail(failingPrompt(2));
		await userEvent.click(canvas.getByRole("button", { name: "Refresh" }));
		await expect(await canvas.findByRole("button", { name: "Run Late Models" })).toBeEnabled();
	},
};

const onSearch = fn();

function ClosableSearch() {
	const [open, setOpen] = useState(true);
	return (
		<div className="p-8">
			{open && <SearchBox value="" onSearch={onSearch} />}
			<button type="button" onClick={() => setOpen(false)}>
				Leave
			</button>
		</div>
	);
}

export const LeavingDropsAPendingSearch: StoryObj = {
	render: () => <ClosableSearch />,
	play: async ({ canvasElement }) => {
		onSearch.mockClear();
		const canvas = within(canvasElement);
		await userEvent.type(canvas.getByRole("searchbox"), "a");
		await userEvent.click(canvas.getByRole("button", { name: "Leave" }));
		await new Promise((resolve) => setTimeout(resolve, 600));
		await expect(onSearch).not.toHaveBeenCalled();
	},
};

function ClearableSearch() {
	const [term, setTerm] = useState("");
	return (
		<div className="p-8">
			<SearchBox value={term} onSearch={setTerm} />
			<p>Searching: {term}</p>
			<button type="button" onClick={() => setTerm("")}>
				Clear Filters
			</button>
		</div>
	);
}

export const SearchFollowsClearedFilters: StoryObj = {
	render: () => <ClearableSearch />,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.type(canvas.getByRole("searchbox"), "acme");
		await canvas.findByText("Searching: acme");
		await expect(canvas.getByRole("searchbox")).toHaveValue("acme");
		await userEvent.click(canvas.getByRole("button", { name: "Clear Filters" }));
		await expect(canvas.getByRole("searchbox")).toHaveValue("");
	},
};

function DelayDialog() {
	const [open, setOpen] = useState(false);
	return (
		<DelayOverrideDialog
			brand={{ id: "brand-1", name: "Acme", delayOverrideHours: null, defaultCadenceHours: 4.8 }}
			open={open}
			onOpenChange={setOpen}
			onUpdate={() => {}}
		/>
	);
}

export const FractionalCadenceSavesWholeHours: StoryObj = {
	render: () => <DelayDialog />,
	play: async ({ canvasElement }) => {
		updateDelayOverrideFn.mockClear();
		await userEvent.click(within(canvasElement).getByRole("button"));
		await userEvent.click(await screen.findByRole("button", { name: "Update" }));
		await waitFor(() =>
			expect(updateDelayOverrideFn).toHaveBeenCalledWith({ data: { brandId: "brand-1", delayOverrideHours: 5 } }),
		);
	},
};

const Dashboard = Route.options.component as ComponentType;

export const WarnsOnAnOpenPageOnceTheWorkerStops: StoryObj = {
	beforeEach: () => {
		setMockLastCheckAt(hoursFromNow(-0.2));
		const { now } = Date;
		return () => {
			Date.now = now;
		};
	},
	render: () => (
		<WithRefresh>
			<Dashboard />
		</WithRefresh>
	),
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await canvas.findByText(/Schedules checked 12 minutes ago/);
		await expect(canvas.queryByRole("alert")).toBeNull();

		const { now } = Date;
		Date.now = () => now() + 10 * 60_000;
		await userEvent.click(canvas.getByRole("button", { name: "Refresh" }));
		await expect(await canvas.findByRole("alert")).toHaveTextContent("22 minutes ago");
	},
};
