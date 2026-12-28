import { useSearch } from "@tanstack/react-router";
import { parseCountryFilter, parseLanguageFilter } from "@workspace/config/markets";
import { CountryFlag } from "@workspace/ui/brand/country-flag";
import { ModelIcon } from "@workspace/ui/brand/model-icon";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Input } from "@workspace/ui/components/input";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@workspace/ui/components/input-group";
import { Popover, PopoverContent, PopoverTrigger } from "@workspace/ui/components/popover";
import { Spinner } from "@workspace/ui/components/spinner";
import { ChevronDown, Clock, Globe, Languages, ListFilter, Search, Tag as TagIcon, X } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { MdSelectAll } from "react-icons/md";
import { formatLookbackLabel, LookbackPicker } from "@/components/lookback-picker";
import { SEARCH_DEBOUNCE_MS } from "@/hooks/use-debounced-value";
import { DEFAULT_LOOKBACK, type LookbackPeriod, parseCustomLookback } from "@/lib/lookback";
import { BRAND_ROUTE_ID } from "@/lib/route-subject";
import { m } from "@/paraglide/messages";

export { ALL_MODELS_VALUE } from "@workspace/config/model-filter";

import { ALL_MODELS_VALUE, iconIdForModelFilter, labelForModelFilter } from "@workspace/config/model-filter";
// Filter state lives only in the URL. Each widget selects just its own search
// key so one filter's click doesn't re-render the others.
import { useBrand } from "@/hooks/use-brands";
import { coerceLookback, joinTags, splitTags, useFilterNavigate } from "@/hooks/use-list-filters";
import { countryName, languageName } from "@/lib/market-names";
import { getAvailableModels, groupTrackedTargets, type TrackedTarget } from "@/lib/model-filter";
import { getLocale } from "@/paraglide/runtime";

function iconForModel(model: string, className = "size-3.5") {
	if (model === ALL_MODELS_VALUE) return <MdSelectAll className={className} />;
	return <ModelIcon iconId={iconIdForModelFilter(model)} className={className} />;
}

type FilterTriggerButtonProps = {
	icon: ReactNode;
	label: string;
	active?: boolean;
	badgeCount?: number;
} & React.ComponentProps<"button">;

// Props reach the Button itself so a trigger's `render` prop can hand it the ref;
// a wrapping div would become the trigger instead.
export function FilterTriggerButton({
	icon,
	label,
	active,
	badgeCount,
	className,
	...props
}: FilterTriggerButtonProps) {
	return (
		<Button
			variant="outline"
			size="sm"
			{...props}
			className={`h-8 gap-1.5 cursor-pointer font-normal ${
				active ? "border-foreground/30 bg-accent/50" : ""
			} ${className ?? ""}`}
		>
			<span className="text-muted-foreground flex items-center">{icon}</span>
			<span className="text-foreground">{label}</span>
			{badgeCount !== undefined && badgeCount > 0 && (
				<span className="ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-medium text-primary-foreground">
					{badgeCount}
				</span>
			)}
			<ChevronDown className="size-3.5 text-muted-foreground" />
		</Button>
	);
}

function ModelDropdown({ trackedTargets }: { trackedTargets: TrackedTarget[] }) {
	const availableModels = getAvailableModels(trackedTargets);
	const defaultModel = availableModels.includes(ALL_MODELS_VALUE)
		? ALL_MODELS_VALUE
		: (availableModels[0] ?? ALL_MODELS_VALUE);
	const urlModel = useSearch({ from: BRAND_ROUTE_ID, select: (s) => s.model });
	const setFilters = useFilterNavigate();
	// A stale deep link can name a model this brand no longer tracks.
	const selected = urlModel && availableModels.includes(urlModel) ? urlModel : defaultModel;

	const handleChange = (next: string) => {
		setFilters({ model: next === defaultModel ? undefined : next });
	};

	if (availableModels.length <= 1) return null;
	const isFiltered = selected !== ALL_MODELS_VALUE;
	// Scraped, API and grounded answer different questions, so they're grouped as on the LLMs page.
	const groups = groupTrackedTargets(trackedTargets);
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<FilterTriggerButton
						icon={iconForModel(selected)}
						label={labelForModelFilter(selected)}
						active={isFiltered}
					/>
				}
			/>
			<DropdownMenuContent align="start" className="w-56">
				<DropdownMenuRadioGroup value={selected} onValueChange={handleChange}>
					<DropdownMenuRadioItem value={ALL_MODELS_VALUE} className="cursor-pointer gap-2">
						{iconForModel(ALL_MODELS_VALUE)}
						{labelForModelFilter(ALL_MODELS_VALUE)}
					</DropdownMenuRadioItem>
					{groups.map((group) => (
						<DropdownMenuGroup key={group.tier}>
							<DropdownMenuLabel className="text-muted-foreground text-xs font-medium">{group.label}</DropdownMenuLabel>
							{group.values.map((value) => (
								<DropdownMenuRadioItem key={value} value={value} className="cursor-pointer gap-2">
									{iconForModel(value)}
									{labelForModelFilter(value)}
								</DropdownMenuRadioItem>
							))}
						</DropdownMenuGroup>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function LookbackDropdown() {
	const urlLookback = useSearch({ from: BRAND_ROUTE_ID, select: (s) => s.lookback });
	const setFilters = useFilterNavigate();
	const selected = coerceLookback(urlLookback, DEFAULT_LOOKBACK);

	const handleChange = (next: LookbackPeriod) => {
		setFilters({ lookback: next === DEFAULT_LOOKBACK ? undefined : next });
	};

	return (
		<LookbackPicker
			value={selected}
			defaultValue={DEFAULT_LOOKBACK}
			onChange={handleChange}
			trigger={
				<FilterTriggerButton
					icon={<Clock className="size-3.5" />}
					label={formatLookbackLabel(selected)}
					active={parseCustomLookback(selected) !== null}
				/>
			}
		/>
	);
}

function TagsDropdown({ availableTags }: { availableTags: readonly string[] }) {
	const urlTags = useSearch({ from: BRAND_ROUTE_ID, select: (s) => s.tags });
	const setFilters = useFilterNavigate();
	const selected = useMemo(() => splitTags(urlTags), [urlTags]);

	const commit = (next: string[]) => {
		setFilters({ tags: joinTags(next) });
	};
	const toggle = (tag: string) => {
		commit(selected.includes(tag) ? selected.filter((t) => t !== tag) : [...selected, tag]);
	};

	const [open, setOpen] = useState(false);

	return (
		<Popover open={open} onOpenChange={setOpen} modal={false}>
			<PopoverTrigger
				render={
					<FilterTriggerButton
						icon={<TagIcon className="size-3.5" />}
						label={m.tags()}
						active={selected.length > 0}
						badgeCount={selected.length > 0 ? selected.length : undefined}
					/>
				}
			/>
			<PopoverContent align="start" className="w-64 p-0" initialFocus={false}>
				<div className="flex items-center justify-between px-3 h-10 border-b">
					<span className="font-medium text-sm">{m.tags()}</span>
					{selected.length > 0 && (
						<button
							type="button"
							onClick={() => commit([])}
							className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
						>
							{m.clear()}
						</button>
					)}
				</div>
				{availableTags.length === 0 ? (
					<p className="text-sm text-muted-foreground py-6 text-center">{m.no_tags_available()}</p>
				) : (
					<div className="py-1 max-h-64 overflow-y-auto">
						{availableTags.map((tag) => {
							const checked = selected.includes(tag);
							return (
								<button
									key={tag}
									type="button"
									onClick={(e) => {
										// Keep the popover open so several tags can be picked at once.
										e.preventDefault();
										e.stopPropagation();
										toggle(tag);
									}}
									className={`flex w-full items-center gap-2.5 py-1.5 px-3 cursor-pointer text-left text-sm ${
										checked ? "bg-accent" : "hover:bg-muted"
									}`}
								>
									<Checkbox checked={checked} className="pointer-events-none" />
									<span className="capitalize flex-1">{tag}</span>
								</button>
							);
						})}
					</div>
				)}
			</PopoverContent>
		</Popover>
	);
}

type LocaleKind = "countries" | "languages";

const LOCALE_FILTERS = {
	countries: {
		label: () => m.countries(),
		icon: <Globe className="size-3.5" />,
		parse: parseCountryFilter,
		name: countryName,
	},
	languages: {
		label: () => m.languages(),
		icon: <Languages className="size-3.5" />,
		parse: parseLanguageFilter,
		name: languageName,
	},
};

function LocaleDropdown({ kind }: { kind: LocaleKind }) {
	const { icon, parse, name } = LOCALE_FILTERS[kind];
	const label = LOCALE_FILTERS[kind].label();
	const { data: brand } = useBrand();
	const urlValue = useSearch({ from: BRAND_ROUTE_ID, select: (s) => s[kind] });
	const setFilters = useFilterNavigate();
	const selected = useMemo(() => parse(urlValue), [parse, urlValue]);
	const [open, setOpen] = useState(false);

	const inUse = brand?.locales?.[kind] ?? [];
	if (inUse.length <= 1 && selected.length === 0) return null;
	const unused = selected.filter((code) => !inUse.some((entry) => entry.code === code));
	const available = [...inUse, ...unused.map((code) => ({ code, prompts: 0 }))].sort((a, b) =>
		name(a.code).localeCompare(name(b.code), getLocale()),
	);

	const commit = (next: string[]) => setFilters({ [kind]: joinTags(next) });
	const toggle = (code: string) =>
		commit(selected.includes(code) ? selected.filter((entry) => entry !== code) : [...selected, code]);

	return (
		<Popover open={open} onOpenChange={setOpen} modal={false}>
			<PopoverTrigger
				render={
					<FilterTriggerButton
						icon={icon}
						label={label}
						active={selected.length > 0}
						badgeCount={selected.length > 0 ? selected.length : undefined}
					/>
				}
			/>
			<PopoverContent align="start" className="w-64 p-0" initialFocus={false}>
				<div className="flex items-center justify-between px-3 h-10 border-b">
					<span className="font-medium text-sm">{label}</span>
					{selected.length > 0 && (
						<button
							type="button"
							onClick={() => commit([])}
							className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
						>
							{m.clear()}
						</button>
					)}
				</div>
				<div className="py-1 max-h-64 overflow-y-auto">
					{available.map(({ code, prompts }) => {
						const checked = selected.includes(code);
						return (
							<button
								key={code}
								type="button"
								onClick={(e) => {
									e.preventDefault();
									e.stopPropagation();
									toggle(code);
								}}
								className={`flex w-full items-center gap-2.5 py-1.5 px-3 cursor-pointer text-left text-sm ${
									checked ? "bg-accent" : "hover:bg-muted"
								}`}
							>
								<Checkbox checked={checked} className="pointer-events-none" />
								{kind === "countries" && <CountryFlag country={code} />}
								<span className="flex-1">{name(code)}</span>
								<span className="text-xs text-muted-foreground tabular-nums">
									{m.count_prompts({ count: prompts })}
								</span>
							</button>
						);
					})}
				</div>
			</PopoverContent>
		</Popover>
	);
}

export interface PromptOption {
	id: string;
	value: string;
}

/** Multi-select over a brand's prompts, searchable because a brand can have hundreds. */
function PromptsDropdown({ prompts }: { prompts: readonly PromptOption[] }) {
	const urlPrompts = useSearch({ from: BRAND_ROUTE_ID, select: (s) => s.prompts });
	const setFilters = useFilterNavigate();
	const selected = useMemo(() => splitTags(urlPrompts), [urlPrompts]);
	const [open, setOpen] = useState(false);
	const [search, setSearch] = useState("");

	const visible = useMemo(() => {
		const needle = search.trim().toLowerCase();
		const matching = needle ? prompts.filter((p) => p.value.toLowerCase().includes(needle)) : prompts;
		// Picked prompts stay at the top so they can be unpicked without scrolling.
		return [...matching].sort(
			(a, b) => Number(selected.includes(b.id)) - Number(selected.includes(a.id)) || a.value.localeCompare(b.value),
		);
	}, [prompts, search, selected]);

	const commit = (next: string[]) => setFilters({ prompts: joinTags(next) });
	const toggle = (id: string) => commit(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);

	return (
		<Popover open={open} onOpenChange={setOpen} modal={false}>
			<PopoverTrigger
				render={
					<FilterTriggerButton
						icon={<ListFilter className="size-3.5" />}
						label={m.prompts()}
						active={selected.length > 0}
						badgeCount={selected.length > 0 ? selected.length : undefined}
					/>
				}
			/>
			<PopoverContent align="start" className="w-96 p-0">
				<div className="flex items-center justify-between px-3 h-10 border-b">
					<span className="font-medium text-sm">{m.prompts()}</span>
					{selected.length > 0 && (
						<button
							type="button"
							onClick={() => commit([])}
							className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
						>
							{m.clear()}
						</button>
					)}
				</div>
				<div className="p-2 border-b">
					<Input
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						placeholder={m.search_prompts()}
						className="h-8 text-sm"
					/>
				</div>
				{visible.length === 0 ? (
					<p className="text-sm text-muted-foreground py-6 text-center">{m.no_prompts_match()}</p>
				) : (
					<div className="py-1 max-h-72 overflow-y-auto">
						{visible.map((prompt) => {
							const checked = selected.includes(prompt.id);
							return (
								<button
									key={prompt.id}
									type="button"
									onClick={(e) => {
										// Keep the popover open so several prompts can be picked at once.
										e.preventDefault();
										e.stopPropagation();
										toggle(prompt.id);
									}}
									className={`flex w-full items-start gap-2.5 py-1.5 px-3 cursor-pointer text-left text-sm ${
										checked ? "bg-accent" : "hover:bg-muted"
									}`}
								>
									<Checkbox checked={checked} className="pointer-events-none mt-0.5" />
									<span className="flex-1 line-clamp-2">{prompt.value || m.untitled_prompt()}</span>
								</button>
							);
						})}
					</div>
				)}
			</PopoverContent>
		</Popover>
	);
}

function SearchInput({
	placeholder = m.search_prompts(),
	searching = false,
	debounceMs = SEARCH_DEBOUNCE_MS,
}: {
	placeholder?: string;
	searching?: boolean;
	debounceMs?: number;
}) {
	const urlValue = useSearch({ from: BRAND_ROUTE_ID, select: (s) => s.q });
	const setFilters = useFilterNavigate();
	const value = urlValue ?? "";

	const [local, setLocal] = useState(value);
	// Ignore the URL echo while a local value is being committed; otherwise an
	// intervening render can restore stale text and make the input flash.
	const pendingTargetRef = useRef<string | null>(null);

	useEffect(() => {
		if (pendingTargetRef.current !== null) {
			if (value === pendingTargetRef.current) {
				pendingTargetRef.current = null; // our push committed
				return;
			}
			// The URL moved to something other than what we were pushing —
			// an external clearFilters() or direct navigation wins.
			pendingTargetRef.current = null;
			setLocal(value);
			return;
		}
		setLocal(value);
	}, [value]);

	useEffect(() => {
		if (local === value) return;
		if (local === pendingTargetRef.current) return;
		const timer = setTimeout(() => {
			pendingTargetRef.current = local;
			setFilters({ q: local.length ? local : undefined });
		}, debounceMs);
		return () => clearTimeout(timer);
	}, [local, value, setFilters, debounceMs]);

	const clear = () => {
		setLocal("");
		if (value !== "") {
			pendingTargetRef.current = "";
			setFilters({ q: undefined });
		} else {
			pendingTargetRef.current = null;
		}
	};

	return (
		<InputGroup className="h-8 sm:w-64">
			<InputGroupInput
				value={local}
				onChange={(e) => setLocal(e.target.value)}
				placeholder={placeholder}
				className="h-8 text-sm"
			/>
			<InputGroupAddon className="pl-2.5">
				{searching ? <Spinner className="size-3.5" aria-label={m.searching()} /> : <Search className="size-3.5" />}
			</InputGroupAddon>
			{local && (
				<InputGroupAddon align="inline-end" className="pr-1.5">
					<InputGroupButton size="icon-xs" onClick={clear} className="cursor-pointer" aria-label={m.clear_search()}>
						<X className="size-3.5" />
					</InputGroupButton>
				</InputGroupAddon>
			)}
		</InputGroup>
	);
}

// The count comes in as a prop so the prompts-summary query has a single owner.
function ResultCount({ count, total }: { count: number | undefined; total?: number }) {
	const tags = useSearch({ from: BRAND_ROUTE_ID, select: (s) => s.tags });
	const countries = useSearch({ from: BRAND_ROUTE_ID, select: (s) => s.countries });
	const languages = useSearch({ from: BRAND_ROUTE_ID, select: (s) => s.languages });
	const prompts = useSearch({ from: BRAND_ROUTE_ID, select: (s) => s.prompts });
	const q = useSearch({ from: BRAND_ROUTE_ID, select: (s) => s.q });
	const active = Boolean(tags) || Boolean(countries) || Boolean(languages) || Boolean(prompts) || Boolean(q);
	if (!active || count === undefined) return null;
	const showTotal = total !== undefined && total !== count;
	return (
		<span className="text-xs text-muted-foreground tabular-nums ml-1">
			{showTotal
				? m.count_of_total_results({
						count: count.toLocaleString(getLocale()),
						total: total.toLocaleString(getLocale()),
					})
				: m.results_count({ count })}
		</span>
	);
}

export function FilterBar({
	availableTags,
	promptOptions,
	trackedTargets,
	showSearch,
	searchPlaceholder,
	showModelSelector,
	resultCount,
	resultTotal,
	searching,
	searchDebounceMs,
	extraControls,
}: {
	availableTags: readonly string[];
	/** Passing these adds the Prompts filter; omit on pages that don't filter by prompt. */
	promptOptions?: readonly PromptOption[];
	trackedTargets: TrackedTarget[];
	showSearch: boolean;
	searchPlaceholder?: string;
	showModelSelector: boolean;
	/** Only passed by pages that filter a list; omit on pages with a single aggregate view (e.g. Citations). */
	resultCount?: number;
	/** Unfiltered count — when it differs from `resultCount` the line reads "n of m results". */
	resultTotal?: number;
	/** For searches slow enough that the input should show they're still running. */
	searching?: boolean;
	searchDebounceMs?: number;
	/** Page-specific controls rendered inline with the dropdown group
	 *  (e.g. the prompts list's sort dropdown). */
	extraControls?: ReactNode;
}) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-2">
			<div className="flex flex-wrap items-center gap-1.5">
				{showModelSelector && <ModelDropdown trackedTargets={trackedTargets} />}
				<TagsDropdown availableTags={availableTags} />
				<LocaleDropdown kind="countries" />
				<LocaleDropdown kind="languages" />
				<LookbackDropdown />
				{promptOptions && <PromptsDropdown prompts={promptOptions} />}
				{extraControls}
				<ResultCount count={resultCount} total={resultTotal} />
			</div>
			{showSearch && (
				<SearchInput placeholder={searchPlaceholder} searching={searching} debounceMs={searchDebounceMs} />
			)}
		</div>
	);
}

// Data-fetching consumers that need the full filter set use
// `useListFilters` from "@/hooks/use-list-filters".
