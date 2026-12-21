import type { Meta, StoryObj } from "@storybook/react";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { PromptVariantsMenu } from "@/components/prompt-variants";

const meta = {
	title: "Components/PromptCountries",
} satisfies Meta;

export default meta;

const VARIANTS = [
	{ id: "1", value: "best crm for small business", enabled: true, market: { country: "US", language: "en" } },
	{ id: "2", value: "welches CRM für Start-ups", enabled: true, market: { country: "DE", language: "de" } },
	{ id: "3", value: "meilleur CRM pour PME", enabled: false, market: { country: "FR", language: "fr" } },
];

function Controls() {
	const [selected, setSelected] = useState(VARIANTS.map((variant) => variant.id));
	return (
		<div className="flex items-center justify-end gap-1.5 p-8">
			<PromptVariantsMenu variants={VARIANTS} selected={selected} onChange={setSelected} />
		</div>
	);
}

/** The prompt page starts on every variant of the question, and the menu narrows it to some of them. */
export const Variants: StoryObj = {
	render: () => <Controls />,
	play: async ({ canvasElement }) => {
		const canvas = within(canvasElement);
		await userEvent.click(canvas.getByRole("button", { name: /Variants/ }));
		const page = within(document.body);
		const german = await page.findByRole("button", { name: /welches CRM für Start-ups/ });
		await expect(within(german).getByRole("checkbox")).toBeChecked();
		await expect(page.getByRole("button", { name: /meilleur CRM pour PME.*Disabled.*French/ })).toBeVisible();
		await userEvent.click(german);
		await expect(within(german).getByRole("checkbox")).not.toBeChecked();
		await expect(page.getByRole("button", { name: "Select All" })).toBeVisible();
	},
};
