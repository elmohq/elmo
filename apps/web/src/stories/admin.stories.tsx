import type { Meta, StoryObj } from "@storybook/react";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import { BrandDetail } from "@/components/admin/brand-detail";
import { SearchBox } from "@/components/admin/brand-filters";
import { setMockAdminBrandDetail } from "./_mocks/server-admin";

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
