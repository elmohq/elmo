import { useNavigate, useSearch } from "@tanstack/react-router";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { ArrowUpDown } from "lucide-react";
import { FilterTriggerButton } from "@/components/filter-bar";
import { coercePromptOrder, DEFAULT_PROMPT_ORDER, PROMPT_ORDER_OPTIONS, type PromptOrder } from "@/lib/prompt-order";
import { m } from "@/paraglide/messages.js";

/** Sort control for the prompts list. Reads/writes the `order` URL key
 *  the visibility route declares in its `validateSearch`. Like the filter-bar
 *  widgets it subscribes to just its own key, and writes with `replace` + no
 *  scroll reset, dropping the key when set back to the default so default
 *  state keeps a clean URL. */
export function PromptOrderDropdown() {
	const navigate = useNavigate();
	const selected = useSearch({
		strict: false,
		select: (s) => coercePromptOrder((s as { order?: unknown }).order),
	});

	const setOrder = (next: PromptOrder) =>
		navigate({
			to: ".",
			search: (prev: Record<string, unknown>) => ({
				...prev,
				order: next === DEFAULT_PROMPT_ORDER ? undefined : next,
			}),
			replace: true,
			resetScroll: false,
		});

	// The button reads "Sort" in the default state and otherwise echoes the
	// chosen order's menu label (arrows and all).
	const label =
		selected === DEFAULT_PROMPT_ORDER
			? m.prompt_order_dropdown_sort()
			: (PROMPT_ORDER_OPTIONS.find((o) => o.value === selected)?.label ?? m.prompt_order_dropdown_sort());

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<FilterTriggerButton
						icon={<ArrowUpDown className="size-3.5" />}
						label={label}
						active={selected !== DEFAULT_PROMPT_ORDER}
					/>
				}
			/>
			<DropdownMenuContent align="start" className="w-60">
				<DropdownMenuRadioGroup value={selected} onValueChange={(v) => setOrder(v as PromptOrder)}>
					{PROMPT_ORDER_OPTIONS.map((o) => (
						<DropdownMenuRadioItem key={o.value} value={o.value} className="cursor-pointer whitespace-nowrap">
							{o.label}
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
