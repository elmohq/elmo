import { languageName, type Market, marketId } from "@workspace/config/markets";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@workspace/ui/components/popover";
import { cn } from "@workspace/ui/lib/utils";
import { List } from "lucide-react";
import { CountryFlag } from "@/components/country-flag";
import { FilterTriggerButton } from "@/components/filter-bar";

export interface PromptVariant {
	id: string;
	value: string;
	enabled: boolean;
	market: Market;
}

export function PromptVariantsMenu({
	variants,
	selected,
	onChange,
}: {
	/** Every prompt in the group: the parent, then its variants. */
	variants: PromptVariant[];
	selected: readonly string[];
	onChange: (selected: string[]) => void;
}) {
	if (variants.length <= 1) return null;

	// Variants all asked from one country in one language are told apart by their wording alone.
	const showLocales = new Set(variants.map((variant) => marketId(variant.market))).size > 1;
	const allSelected = selected.length === variants.length;
	const toggle = (id: string) => {
		const next = variants.map((variant) => variant.id).filter((entry) => selected.includes(entry) !== (entry === id));
		if (next.length > 0) onChange(next);
	};

	return (
		<Popover modal={false}>
			<PopoverTrigger
				render={
					<FilterTriggerButton
						icon={<List className="size-3.5" />}
						label="Variants"
						active={!allSelected}
						badgeCount={allSelected ? undefined : selected.length}
					/>
				}
			/>
			<PopoverContent align="end" className="w-[32rem] max-w-[calc(100vw-2rem)] p-0" initialFocus={false}>
				<div className="flex h-10 items-center justify-between border-b px-3">
					<span className="text-sm font-medium">Variants</span>
					{!allSelected && (
						<button
							type="button"
							onClick={() => onChange(variants.map((variant) => variant.id))}
							className="cursor-pointer text-xs text-muted-foreground hover:text-foreground"
						>
							Select All
						</button>
					)}
				</div>
				<div className="max-h-80 overflow-y-auto py-1">
					{variants.map((variant) => {
						const checked = selected.includes(variant.id);
						return (
							<button
								key={variant.id}
								type="button"
								onClick={() => toggle(variant.id)}
								className={cn(
									"flex w-full cursor-pointer items-center gap-2.5 px-3 py-1.5 text-left text-sm",
									checked ? "bg-accent" : "hover:bg-muted",
								)}
							>
								<Checkbox checked={checked} className="pointer-events-none" />
								<span className={cn("min-w-0 flex-1", !variant.enabled && "text-muted-foreground")}>
									{variant.value}
									{!variant.enabled && <span className="ml-1.5 text-xs">(Disabled)</span>}
								</span>
								{showLocales && (
									<span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
										<CountryFlag country={variant.market.country} />
										{languageName(variant.market.language)}
									</span>
								)}
							</button>
						);
					})}
				</div>
			</PopoverContent>
		</Popover>
	);
}
