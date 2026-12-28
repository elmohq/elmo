import type { Meta, StoryObj } from "@storybook/react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { BrandDetail } from "@/components/admin/brand-detail";
import { SearchBox } from "@/components/admin/brand-filters";
import { DelayOverrideDialog } from "@/components/admin/delay-override-dialog";
import { WorkerNotice } from "@/components/admin/worker-notice";
import { setMockAdminBrandDetail, updateDelayOverrideFn } from "./_mocks/server-admin";

const meta = { title: "Pages/Admin" } satisfies Meta;

export default meta;

const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

const failingPrompt = (failedCycles: number) => ({
	platformError: null,
	targetColumns: [{ key: "chatgpt", label: "ChatGPT" }],
	prompts: [
		{
			id: "prompt-1",
			value: "best running shoes",
			enabled: true,
			targets: { chatgpt: { lastRunAt: hoursFromNow(-30), isLate: true } },
			job: { state: "created" as const, startAfter: hoursFromNow(1), isDue: false, failedCycles },
		},
	],
});

function DetailWithRefresh() {
	const queryClient = useQueryClient();
	return (
		<div className="p-8">
			<button type="button" onClick={() => queryClient.invalidateQueries()}>
				Refresh
			</button>
			<BrandDetail brandId="brand-1" />
		</div>
	);
}

export const RunNowAgainAfterAFailure: StoryObj = {
	render: () => {
		setMockAdminBrandDetail(failingPrompt(1));
		return <DetailWithRefresh />;
	},
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(await canvas.findByRole("button", { name: "Run Now" }));
		await expect(await canvas.findByRole("button", { name: "Queued" })).toBeDisabled();

		setMockAdminBrandDetail(failingPrompt(2));
		await userEvent.click(canvas.getByRole("button", { name: "Refresh" }));
		await expect(await canvas.findByRole("button", { name: "Run Now" })).toBeEnabled();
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

let clockOffset = 0;

export const WarnsOnAnOpenPageOnceTheWorkerStops: StoryObj = {
	beforeEach: () => {
		clockOffset = 0;
		const { setInterval } = window;
		const { now } = Date;
		window.setInterval = ((run: () => void, ms: number) =>
			setInterval(run, ms === 30_000 ? 100 : ms)) as typeof window.setInterval;
		Date.now = () => now() + clockOffset;
		return () => {
			window.setInterval = setInterval;
			Date.now = now;
		};
	},
	render: () => <WorkerNotice lastCheckAt={hoursFromNow(-0.2)} />,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await expect(canvas.queryByRole("alert")).toBeNull();
		clockOffset = 10 * 60_000;
		await expect(await canvas.findByRole("alert")).toBeVisible();
	},
};
