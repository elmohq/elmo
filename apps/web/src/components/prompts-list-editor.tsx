import { IconInfoCircle } from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import { COUNTRIES_DOCS_URL } from "@workspace/config/constants";
import { countryName } from "@workspace/config/markets";
import { getModelMeta } from "@workspace/config/models";
import {
	PREMIUM_MODELS,
	PREMIUM_RUNS_PER_DAY,
	premiumModelLabel,
	premiumSlotsUsed,
	selectPremiumModels,
} from "@workspace/config/plans";
import { parseBulkPrompts } from "@workspace/lib/bulk-prompts";
import { MAX_PROMPTS } from "@workspace/lib/constants";
import { ModelIcon } from "@workspace/ui/brand/model-icon";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Input } from "@workspace/ui/components/input";
import { Popover, PopoverContent, PopoverTrigger } from "@workspace/ui/components/popover";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Switch } from "@workspace/ui/components/switch";
import { TagsInput } from "@workspace/ui/components/tags-input";
import { Textarea } from "@workspace/ui/components/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { CornerDownRight, Inbox, ListPlus, MoreHorizontal, Plus, Sparkles, X } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { CountrySelect, describePromptCost, LanguageSelect } from "@/components/country-picker";
import { RichMessage } from "@/components/rich-message";
import { type TranslatedDraft, type TranslateFn, TranslatePromptsDialog } from "@/components/translate-prompts-dialog";
import { useDeploymentMode } from "@/hooks/use-deployment-features";
import { useBrandParams, useOrganizationParams } from "@/hooks/use-route-params";
import { describeSkipped } from "@/lib/bulk-paste-notice";
import type { MarketSupport } from "@/lib/market-support";
import { countVariants, groupLeads, insertIntoGroup } from "@/lib/prompt-variants";
import { m } from "@/paraglide/messages.js";

export interface EditablePrompt {
	id?: string;
	_key: string;
	groupId: string;
	value: string;
	enabled: boolean;
	tags: string[];
	systemTags: string[];
	premiumModels: string[];
	country: string | null;
	language: string | null;
	languageChosen?: boolean;
	suggested?: boolean;
}

export interface PromptLocales {
	support: MarketSupport;
	translate: TranslateFn;
	detectLanguage: (text: string) => Promise<string | null>;
}

export interface PremiumAllowance {
	total: number;
	assignedElsewhere: number;
}

export function newPromptEntry(partial?: Partial<EditablePrompt>): EditablePrompt {
	return {
		_key: uuidv4(),
		groupId: partial?.groupId ?? uuidv4(),
		value: partial?.value ?? "",
		enabled: partial?.enabled ?? true,
		tags: partial?.tags ?? [],
		systemTags: partial?.systemTags ?? [],
		premiumModels: partial?.premiumModels ?? [],
		country: partial?.country ?? null,
		language: partial?.language ?? null,
		...(partial?.id ? { id: partial.id } : {}),
		...(partial?.languageChosen ? { languageChosen: true } : {}),
		...(partial?.suggested ? { suggested: true } : {}),
	};
}

/** Both places that offer more pairings send you to the same page. */
function BillingLink({ children }: { children: ReactNode }) {
	const params = useOrganizationParams();
	return (
		<Link to="/app/org/$org/settings/billing" params={params} className="underline">
			{children}
		</Link>
	);
}

/**
 * Which premium models a prompt is tracked on. A popover rather than a checkbox
 * per model because the table has one narrow column for this and the list grows
 * as more models ship a usable web-search tool.
 */
function PremiumModelsField({
	selected,
	promptEnabled,
	atCapacity,
	onChange,
	showLabel,
}: {
	selected: string[];
	promptEnabled: boolean;
	atCapacity: boolean;
	onChange: (models: string[]) => void;
	showLabel?: boolean;
}) {
	const summary = selected.length === 0 ? "None" : selected.map(premiumModelLabel).join(", ");

	return (
		<Popover>
			<PopoverTrigger
				render={
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={!promptEnabled}
						className="h-8 w-full justify-center gap-1 px-2"
						aria-label={m.prompts_list_editor_premium_models({ summary })}
					/>
				}
			>
				{selected.length === 0 ? (
					<span className="text-muted-foreground">{showLabel ? m.prompts_list_editor_premium_none() : "—"}</span>
				) : (
					<>
						{selected.map((model) => (
							<ModelIcon key={model} iconId={getModelMeta(model).iconId} className="size-3.5" />
						))}
						{showLabel && <span className="ml-1 text-xs">{summary}</span>}
					</>
				)}
			</PopoverTrigger>
			<PopoverContent align="end" className="w-64 space-y-1 p-2">
				{PREMIUM_MODELS.map((model) => {
					const checked = selected.includes(model);
					return (
						<button
							type="button"
							key={model}
							disabled={atCapacity && !checked}
							// Normalized through the catalog on every toggle, because that is
							// what the server stores — appending in click order instead would
							// reshuffle the row the moment a save came back.
							onClick={() =>
								onChange(selectPremiumModels(checked ? selected.filter((m) => m !== model) : [...selected, model]))
							}
							className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
						>
							<Checkbox checked={checked} disabled={atCapacity && !checked} className="pointer-events-none" />
							<ModelIcon iconId={getModelMeta(model).iconId} className="size-4" />
							<span className="flex-1">{premiumModelLabel(model)}</span>
							<span className="font-mono text-[10px] text-muted-foreground tabular-nums">
								{m.common_day({ PREMIUM_RUNS_PER_DAY })}
							</span>
						</button>
					);
				})}
				{atCapacity && (
					<p className="px-2 pt-1 text-xs text-muted-foreground">
						<RichMessage
							message={m.prompts_list_editor_no_premium_pairings_left}
							tags={{ billing: (children) => <BillingLink>{children}</BillingLink> }}
						/>
					</p>
				)}
			</PopoverContent>
		</Popover>
	);
}

/**
 * Every column layout the table can take, spelled out rather than assembled at
 * runtime: Tailwind only generates class names that appear literally in source.
 */
const GRID_COLS: Record<string, string> = {
	"system-basic": "md:grid-cols-[2.25rem_minmax(0,1fr)_6rem_minmax(14rem,1fr)_2.75rem]",
	"system-premium": "md:grid-cols-[2.25rem_minmax(0,1fr)_6rem_minmax(14rem,1fr)_5.5rem_2.75rem]",
	"plain-basic": "md:grid-cols-[2.25rem_minmax(0,1fr)_minmax(14rem,1fr)_2.75rem]",
	"plain-premium": "md:grid-cols-[2.25rem_minmax(0,1fr)_minmax(14rem,1fr)_5.5rem_2.75rem]",
	"system-basic-country": "md:grid-cols-[2.25rem_minmax(0,1fr)_6rem_minmax(10rem,1fr)_6rem_8rem_2.75rem]",
	"system-premium-country": "md:grid-cols-[2.25rem_minmax(0,1fr)_6rem_minmax(10rem,1fr)_6rem_8rem_5.5rem_2.75rem]",
	"plain-basic-country": "md:grid-cols-[2.25rem_minmax(0,1fr)_minmax(10rem,1fr)_6rem_8rem_2.75rem]",
	"plain-premium-country": "md:grid-cols-[2.25rem_minmax(0,1fr)_minmax(10rem,1fr)_6rem_8rem_5.5rem_2.75rem]",
};

/** Columns: [select] [text] [system?] [tags] [country and language?] [premium?] [switch]. */
function gridColsFor(columns: { system: boolean; premium: boolean; country: boolean }): string {
	const key = `${columns.system ? "system" : "plain"}-${columns.premium ? "premium" : "basic"}`;
	return GRID_COLS[columns.country ? `${key}-country` : key];
}

interface PromptsListEditorProps {
	prompts: EditablePrompt[];
	onChange: (next: EditablePrompt[]) => void;
	showSystemTags?: boolean;
	/** `_key`s of rows edited since the last save, flagged with an accent rail
	 *  so a change is findable in a list of up to {@link MAX_PROMPTS} rows. */
	changedKeys?: ReadonlySet<string>;
	/** Omit to hide the premium column — self-hosted, or a plan with no pool. */
	premium?: PremiumAllowance;
	variants?: boolean;
	locales?: PromptLocales;
	leading?: ReactNode;
	pendingRows?: number;
}

function useBulkPaste(filledValues: string[], onAdd: (values: string[]) => void) {
	const [bulkOpen, setBulkOpen] = useState(false);
	const [bulkText, setBulkText] = useState("");

	const bulkPreview = useMemo(
		() => parseBulkPrompts(bulkText, { existing: filledValues, limit: MAX_PROMPTS }),
		[bulkText, filledValues],
	);

	// Over capacity blocks the whole paste rather than quietly taking the lines
	// that fit, so nobody submits a list believing all of it landed.
	const overCapacity = bulkPreview.skipped.overCapacity.length;
	const closeBulk = () => {
		setBulkOpen(false);
		setBulkText("");
	};

	return {
		bulkOpen,
		setBulkOpen,
		bulkText,
		setBulkText,
		bulkPreview,
		bulkNotice: bulkText.trim().length > 0 ? describeSkipped(bulkPreview.skipped) : null,
		bulkError:
			overCapacity > 0 ? m.prompts_list_editor_this_paste_is_prompt_over_the({ overCapacity, MAX_PROMPTS }) : null,
		closeBulk,
		addBulk: () => {
			if (bulkPreview.added.length === 0 || overCapacity > 0) return;
			onAdd(bulkPreview.added);
			closeBulk();
		},
	};
}

/** Counted against the current prompts, so keys from regenerated suggestions don't linger. */
function useRowSelection(prompts: EditablePrompt[]) {
	const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
	const liveSelectedCount = prompts.reduce((count, p) => (selectedKeys.has(p._key) ? count + 1 : count), 0);
	const allSelected = prompts.length > 0 && liveSelectedCount === prompts.length;

	return {
		selectedKeys,
		liveSelectedCount,
		allSelected,
		toggleSelect: (key: string) =>
			setSelectedKeys((prev) => {
				const next = new Set(prev);
				if (next.has(key)) next.delete(key);
				else next.add(key);
				return next;
			}),
		toggleSelectAll: () => setSelectedKeys(allSelected ? new Set() : new Set(prompts.map((p) => p._key))),
		clearSelection: () => setSelectedKeys(new Set()),
	};
}

function ColumnHeader({
	gridCols,
	showSystemTags,
	premium,
	showCountry,
	allSelected,
	onToggleSelectAll,
	disabled,
}: {
	gridCols: string;
	showSystemTags: boolean;
	premium?: PremiumAllowance;
	showCountry: boolean;
	allSelected: boolean;
	onToggleSelectAll: () => void;
	disabled: boolean;
}) {
	return (
		<div className={`hidden md:grid ${gridCols} gap-2 text-sm font-medium text-muted-foreground border-b pb-2`}>
			<div className="flex justify-center">
				<Checkbox
					checked={allSelected}
					onCheckedChange={onToggleSelectAll}
					disabled={disabled}
					aria-label={
						allSelected ? m.prompts_list_editor_deselect_all_prompts() : m.prompts_list_editor_select_all_prompts()
					}
				/>
			</div>
			<div className="flex items-center gap-1 min-w-0">
				{m.prompts_list_editor_prompt_text()}
				<Tooltip>
					<TooltipTrigger render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />} />
					<TooltipContent>
						<p className="max-w-xs">{m.prompts_list_editor_the_question_or_query_that_will()}</p>
					</TooltipContent>
				</Tooltip>
			</div>
			{showSystemTags && (
				<div className="hidden md:flex items-center gap-1">
					{m.prompts_list_editor_system()}
					<Tooltip>
						<TooltipTrigger render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />} />
						<TooltipContent>
							<p className="max-w-xs">{m.prompts_list_editor_auto_generated_tags_like_branded_or()}</p>
						</TooltipContent>
					</Tooltip>
				</div>
			)}
			<div className="flex items-center gap-1 min-w-0">
				{m.common_tags()}
				<Tooltip>
					<TooltipTrigger render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />} />
					<TooltipContent>
						<p className="max-w-xs">{m.prompts_list_editor_custom_labels_to_organize_and_filter()}</p>
					</TooltipContent>
				</Tooltip>
			</div>
			{showCountry && <LocaleHeaders />}
			{premium && (
				<div className="flex items-center justify-center gap-1">
					{m.prompts_list_editor_premium()}
					<Tooltip>
						<TooltipTrigger render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />} />
						<TooltipContent>
							<p className="max-w-xs">{m.prompts_list_editor_also_track_this_prompt_on_a({ PREMIUM_RUNS_PER_DAY })}</p>
						</TooltipContent>
					</Tooltip>
				</div>
			)}
			<div className="flex justify-center">
				<span className="sr-only">{m.prompts_list_editor_enabled()}</span>
			</div>
		</div>
	);
}

const ACTIONS_PADDING = ["", "pr-8", "pr-14"];

const FIELD_ACTION_CLASS =
	"flex size-6 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground";

function RowMenu({
	prompt,
	onAddVariant,
	onTranslate,
}: {
	prompt: EditablePrompt;
	onAddVariant?: () => void;
	onTranslate?: () => void;
}) {
	if (!onAddVariant && !onTranslate) return null;
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<button
						type="button"
						aria-label={m.prompts_list_editor_actions_for({ prompt: prompt.value })}
						className={FIELD_ACTION_CLASS}
					/>
				}
			>
				<MoreHorizontal className="size-4" />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				{onAddVariant && (
					<DropdownMenuItem onClick={onAddVariant} className="cursor-pointer">
						{m.prompts_list_editor_add_variant()}
					</DropdownMenuItem>
				)}
				{onTranslate && (
					<DropdownMenuItem onClick={onTranslate} className="cursor-pointer">
						{m.prompts_list_editor_translate()}
					</DropdownMenuItem>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function PromptTextField({
	prompt,
	lead,
	onValueChange,
	onRemove,
	onAddVariant,
	onTranslate,
	className,
}: {
	prompt: EditablePrompt;
	lead?: EditablePrompt;
	onValueChange: (value: string) => void;
	onRemove: () => void;
	onAddVariant?: () => void;
	onTranslate?: () => void;
	className?: string;
}) {
	const removable = !prompt.id;
	const actions = Number(removable) + Number(Boolean(onAddVariant || onTranslate));
	return (
		<div className={cn("flex items-center gap-1.5", lead && "pl-4", className)}>
			{lead && <CornerDownRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />}
			<div className="relative min-w-0 flex-1">
				{prompt.suggested && (
					<Tooltip>
						<TooltipTrigger
							render={
								<span className="absolute inset-y-0 left-2.5 flex items-center text-primary">
									<Sparkles className="size-3.5" aria-label={m.prompts_list_editor_suggested()} />
								</span>
							}
						/>
						<TooltipContent>{m.prompts_list_editor_suggested_save_to_start_tracking_it()}</TooltipContent>
					</Tooltip>
				)}
				<Input
					value={prompt.value}
					onChange={(e) => onValueChange(e.target.value)}
					placeholder={
						lead ? m.prompts_list_editor_another_wording_of_this_question() : m.prompts_list_editor_enter_prompt_text()
					}
					aria-label={lead ? m.prompts_list_editor_variant_of({ prompt: lead.value }) : undefined}
					className={cn("min-w-0", prompt.suggested && "pl-8", ACTIONS_PADDING[actions])}
				/>
				<div className="absolute inset-y-0 right-1.5 flex items-center gap-0.5">
					<RowMenu prompt={prompt} onAddVariant={onAddVariant} onTranslate={onTranslate} />
					{removable && (
						<button
							type="button"
							onClick={onRemove}
							aria-label={
								prompt.value
									? m.prompts_list_editor_remove({ prompt: prompt.value })
									: m.prompts_list_editor_remove_prompt()
							}
							className={FIELD_ACTION_CLASS}
						>
							<X className="size-3.5" />
						</button>
					)}
				</div>
			</div>
		</div>
	);
}

function LocaleHeaders() {
	const linksToDocs = useDeploymentMode() !== "whitelabel";
	return (
		<>
			<div className="flex items-center gap-1">
				{m.common_country()}
				<Tooltip>
					<TooltipTrigger render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />} />
					<TooltipContent>
						<p className="max-w-xs">
							{m.prompts_list_editor_the_country_this_prompt_is_asked()}
							{linksToDocs && (
								<>
									{" "}
									<a href={COUNTRIES_DOCS_URL} target="_blank" rel="noopener noreferrer" className="underline">
										{m.prompts_list_editor_see_what_each_model_supports()}
									</a>
								</>
							)}
						</p>
					</TooltipContent>
				</Tooltip>
			</div>
			<div className="flex items-center gap-1">
				{m.common_language()}
				<Tooltip>
					<TooltipTrigger render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />} />
					<TooltipContent>
						<p className="max-w-xs">{m.prompts_list_editor_the_language_the_prompt_is_written()}</p>
					</TooltipContent>
				</Tooltip>
			</div>
		</>
	);
}

function PromptLocaleFields({
	prompt,
	support,
	onChange,
}: {
	prompt: EditablePrompt;
	support: MarketSupport;
	onChange: (patch: Partial<Pick<EditablePrompt, "country" | "language" | "languageChosen">>) => void;
}) {
	return (
		<>
			<CountrySelect
				value={prompt.country}
				onChange={(country) => onChange({ country })}
				defaultCountry={support.brandMarket.country}
				disabled={!prompt.enabled}
				abbreviated
			/>
			<LanguageSelect
				value={prompt.language ?? support.brandMarket.language}
				onChange={(language) => onChange({ language, languageChosen: true })}
				disabled={!prompt.enabled}
			/>
		</>
	);
}

const DETECT_DELAY_MS = 400;

function useLanguageAutofill(
	prompt: EditablePrompt,
	detect: PromptLocales["detectLanguage"] | undefined,
	onDetected: (language: string | null) => void,
) {
	const follows = Boolean(detect) && !prompt.id && !prompt.languageChosen;
	const text = prompt.value.trim();
	const latest = useRef({ language: prompt.language, onDetected });
	latest.current = { language: prompt.language, onDetected };

	useEffect(() => {
		if (!follows || !detect || text.length === 0) return;
		let stale = false;
		const timer = setTimeout(() => {
			detect(text)
				.then((language) => {
					if (!stale && language !== latest.current.language) latest.current.onDetected(language);
				})
				.catch(() => {});
		}, DETECT_DELAY_MS);
		return () => {
			stale = true;
			clearTimeout(timer);
		};
	}, [follows, detect, text]);
}

const PENDING_WIDTHS = ["70%", "52%", "63%", "46%", "58%"];

function PendingRows({ count, gridCols }: { count: number; gridCols: string }) {
	return (
		<>
			{PENDING_WIDTHS.slice(0, count).map((width) => (
				<div key={width} aria-hidden className={`grid grid-cols-1 ${gridCols} gap-2 items-center py-2`}>
					<Skeleton className="hidden md:block mx-auto size-4 rounded-[4px]" />
					<Skeleton className="h-4" style={{ width }} />
				</div>
			))}
		</>
	);
}

function PromptRow({
	prompt,
	index,
	total,
	update,
	remove,
	allTagOptions,
	showSystemTags,
	changedKeys,
	premium,
	premiumAtCapacity,
	gridCols,
	selected,
	onToggleSelect,
	lead,
	onAddVariant,
	onTranslate,
	support,
	detectLanguage,
}: {
	prompt: EditablePrompt;
	index: number;
	total: number;
	update: (index: number, patch: Partial<EditablePrompt>) => void;
	remove: (index: number) => void;
	allTagOptions: { value: string }[];
	showSystemTags: boolean;
	changedKeys?: ReadonlySet<string>;
	premium?: PremiumAllowance;
	premiumAtCapacity: boolean;
	gridCols: string;
	selected: boolean;
	onToggleSelect: () => void;
	lead?: EditablePrompt;
	onAddVariant?: () => void;
	onTranslate?: () => void;
	support?: MarketSupport;
	detectLanguage?: PromptLocales["detectLanguage"];
}) {
	useLanguageAutofill(prompt, detectLanguage, (language) => update(index, { language }));
	return (
		<div
			className={cn(
				"-ml-3 border-l-2 pl-3 transition-colors",
				changedKeys?.has(prompt._key) ? "border-amber-500" : "border-transparent",
				!prompt.enabled && "opacity-60",
			)}
		>
			{changedKeys?.has(prompt._key) && <span className="sr-only">{m.prompts_list_editor_has_unsaved_changes()}</span>}
			<div className={`md:hidden flex flex-col gap-2 pb-3 ${index < total - 1 ? "border-b" : ""}`}>
				<div className="flex items-start gap-2">
					<PromptTextField
						prompt={prompt}
						lead={lead}
						onValueChange={(value) => update(index, { value })}
						onRemove={() => remove(index)}
						onAddVariant={onAddVariant}
						onTranslate={onTranslate}
						className="min-w-0 flex-1"
					/>
					<div className="pt-2">
						<Switch
							checked={prompt.enabled}
							onCheckedChange={(checked) => update(index, { enabled: checked })}
							aria-label={
								prompt.enabled ? m.prompts_list_editor_disable_prompt() : m.prompts_list_editor_enable_prompt()
							}
						/>
					</div>
				</div>
				<TagsInput
					value={prompt.tags}
					onValueChange={(tags) => update(index, { tags })}
					options={allTagOptions}
					placeholder={m.prompts_list_editor_add_tag()}
					searchPlaceholder={m.prompts_list_editor_search_or_create_tag()}
					normalizeValue={(raw) => raw.toLowerCase().trim()}
				/>
				{support && (
					<div className="grid grid-cols-2 gap-2">
						<PromptLocaleFields prompt={prompt} support={support} onChange={(patch) => update(index, patch)} />
					</div>
				)}
				{premium && (
					<PremiumModelsField
						selected={prompt.premiumModels}
						promptEnabled={prompt.enabled}
						atCapacity={premiumAtCapacity}
						onChange={(premiumModels) => update(index, { premiumModels })}
						showLabel
					/>
				)}
			</div>

			<div className={`hidden md:grid ${gridCols} gap-2 items-start`}>
				<div className="flex justify-center pt-2">
					<Checkbox
						checked={selected}
						onCheckedChange={onToggleSelect}
						aria-label={m.prompts_list_editor_select_prompt()}
					/>
				</div>
				<PromptTextField
					prompt={prompt}
					lead={lead}
					onValueChange={(value) => update(index, { value })}
					onRemove={() => remove(index)}
					onAddVariant={onAddVariant}
					onTranslate={onTranslate}
				/>
				{showSystemTags && <TagsInput value={prompt.systemTags} onValueChange={() => {}} disabled placeholder="—" />}
				<TagsInput
					value={prompt.tags}
					onValueChange={(tags) => update(index, { tags })}
					options={allTagOptions}
					placeholder={m.prompts_list_editor_add_tag()}
					searchPlaceholder={m.prompts_list_editor_search_or_create_tag()}
					normalizeValue={(raw) => raw.toLowerCase().trim()}
				/>
				{support && (
					<div className="col-span-2 grid grid-cols-subgrid pt-0.5">
						<PromptLocaleFields prompt={prompt} support={support} onChange={(patch) => update(index, patch)} />
					</div>
				)}
				{premium && (
					<div className="flex justify-center pt-1">
						<PremiumModelsField
							selected={prompt.premiumModels}
							promptEnabled={prompt.enabled}
							atCapacity={premiumAtCapacity}
							onChange={(premiumModels) => update(index, { premiumModels })}
						/>
					</div>
				)}
				<div className="flex justify-center pt-2">
					<Switch
						checked={prompt.enabled}
						onCheckedChange={(checked) => update(index, { enabled: checked })}
						aria-label={prompt.enabled ? m.prompts_list_editor_disable_prompt() : m.prompts_list_editor_enable_prompt()}
					/>
				</div>
			</div>
		</div>
	);
}

function BulkPasteBox({ bulk }: { bulk: ReturnType<typeof useBulkPaste> }) {
	return (
		<div className="space-y-2 rounded-md border bg-muted/40 p-3">
			<Textarea
				value={bulk.bulkText}
				onChange={(e) => bulk.setBulkText(e.target.value)}
				placeholder={m.prompts_list_editor_one_prompt_per_line()}
				rows={6}
				aria-label={m.prompts_list_editor_prompts_to_add_one_per_line()}
			/>
			<div className="flex flex-wrap items-center gap-2">
				<Button
					size="sm"
					type="button"
					onClick={bulk.addBulk}
					disabled={bulk.bulkPreview.added.length === 0 || bulk.bulkError !== null}
				>
					{bulk.bulkPreview.added.length > 0
						? m.prompts_list_editor_add_prompts({ count: bulk.bulkPreview.added.length })
						: m.prompts_list_editor_add_prompts_none()}
				</Button>
				<Button variant="ghost" size="sm" type="button" onClick={bulk.closeBulk}>
					{m.common_cancel()}
				</Button>
				{bulk.bulkNotice && <span className="text-xs text-muted-foreground">{bulk.bulkNotice}</span>}
			</div>
			{bulk.bulkError && (
				<p role="alert" className="text-xs text-destructive">
					{bulk.bulkError}
				</p>
			)}
		</div>
	);
}

function AddControls({
	atCapacity,
	canAddRow,
	onAdd,
	bulk,
}: {
	atCapacity: boolean;
	canAddRow: boolean;
	onAdd: () => void;
	bulk: ReturnType<typeof useBulkPaste>;
}) {
	if (atCapacity) {
		return (
			<p className="text-xs text-muted-foreground">
				{m.prompts_list_editor_maximum_of_prompts_allowed_remove_a({ MAX_PROMPTS })}
			</p>
		);
	}
	return (
		<>
			<div className="flex flex-wrap items-center gap-2">
				{canAddRow && (
					<Button
						variant="outline"
						size="sm"
						type="button"
						onClick={onAdd}
						className="flex items-center gap-2 cursor-pointer"
					>
						<Plus className="h-4 w-4" /> {m.prompts_list_editor_add_prompt()}
					</Button>
				)}
				<Button
					variant="outline"
					size="sm"
					type="button"
					onClick={() => bulk.setBulkOpen((open) => !open)}
					className="flex items-center gap-2 cursor-pointer"
				>
					<ListPlus className="h-4 w-4" /> {m.prompts_list_editor_add_multiple()}
				</Button>
			</div>
			{bulk.bulkOpen && <BulkPasteBox bulk={bulk} />}
		</>
	);
}

function SelectionBar({
	count,
	onSetEnabled,
	onClear,
}: {
	count: number;
	onSetEnabled: (enabled: boolean) => void;
	onClear: () => void;
}) {
	return (
		<div className="hidden md:flex flex-wrap items-center justify-between gap-x-2 gap-y-2 rounded-md border bg-muted/40 px-3 py-2 text-sm">
			<span className="text-muted-foreground">
				<RichMessage
					message={m.prompts_list_editor_count_selected}
					inputs={{ count }}
					tags={{ count: (children) => <strong className="text-foreground">{children}</strong> }}
				/>
			</span>
			<div className="flex items-center gap-2">
				<Button type="button" size="sm" variant="outline" onClick={() => onSetEnabled(true)} className="cursor-pointer">
					{m.prompts_list_editor_enable()}
				</Button>
				<Button
					type="button"
					size="sm"
					variant="outline"
					onClick={() => onSetEnabled(false)}
					className="cursor-pointer"
				>
					{m.prompts_list_editor_disable()}
				</Button>
				<Button type="button" size="sm" variant="ghost" onClick={onClear} className="cursor-pointer">
					{m.common_clear()}
				</Button>
			</div>
		</div>
	);
}

function PromptCount({ prompts }: { prompts: EditablePrompt[] }) {
	const tracked = prompts.filter((p) => p.enabled && p.value.trim().length > 0);
	const variantCount = countVariants(tracked);
	return (
		<p className="text-xs text-muted-foreground">
			{variantCount > 0 ? (
				<RichMessage
					message={m.prompts_list_editor_prompts_configured_with_variants}
					inputs={{ tracked: tracked.length, max: MAX_PROMPTS, variants: variantCount }}
					tags={{ count: (children) => <strong>{children}</strong> }}
				/>
			) : (
				<RichMessage
					message={m.prompts_list_editor_prompts_configured}
					inputs={{ tracked: tracked.length, max: MAX_PROMPTS }}
					tags={{ count: (children) => <strong>{children}</strong> }}
				/>
			)}
		</p>
	);
}

function NewPromptNote({ support }: { support: MarketSupport }) {
	return (
		<p className="text-xs text-muted-foreground">
			{m.prompts_list_editor_new_prompts_are_asked_from({ country: countryName(support.brandMarket.country) })}{" "}
			{describePromptCost(support)}
		</p>
	);
}

function toDraftRow(draft: TranslatedDraft, lead: EditablePrompt | undefined): EditablePrompt {
	return newPromptEntry({
		groupId: draft.source.groupId,
		value: draft.value,
		tags: lead?.tags ?? [],
		country: draft.source.country,
		language: draft.language,
		languageChosen: true,
	});
}

export function PromptsListEditor({
	prompts,
	onChange,
	showSystemTags = true,
	changedKeys,
	premium,
	variants = false,
	locales,
	leading,
	pendingRows = 0,
}: PromptsListEditorProps) {
	// The sources outlive `open`, so the dialog still names them while it animates shut.
	const [translation, setTranslation] = useState<{ open: boolean; source: EditablePrompt | null }>({
		open: false,
		source: null,
	});
	const translate = (source: EditablePrompt) => setTranslation({ open: true, source });
	const allTagOptions = useMemo(() => {
		const set = new Set<string>();
		for (const p of prompts) for (const t of p.tags) set.add(t);
		return [...set].sort().map((t) => ({ value: t }));
	}, [prompts]);

	const update = (index: number, patch: Partial<EditablePrompt>) => {
		onChange(prompts.map((p, i) => (i === index ? { ...p, ...patch } : p)));
	};
	const remove = (index: number) => onChange(prompts.filter((_, i) => i !== index));
	const add = () => {
		if (prompts.length >= MAX_PROMPTS) return;
		onChange([...prompts, newPromptEntry()]);
	};

	// A row only takes a slot once it has text. Blank rows are how this editor
	// stages a new prompt and they're dropped on save, so counting them against
	// the cap would refuse prompts the list still has room for.
	const filledValues = useMemo(() => prompts.map((p) => p.value).filter((v) => v.trim().length > 0), [prompts]);
	const atCapacity = filledValues.length >= MAX_PROMPTS;

	const bulk = useBulkPaste(filledValues, (added) =>
		onChange([...prompts, ...added.map((value) => newPromptEntry({ value }))]),
	);

	const { selectedKeys, liveSelectedCount, allSelected, toggleSelect, toggleSelectAll, clearSelection } =
		useRowSelection(prompts);

	const applyEnabledToSelection = (enabled: boolean) => {
		if (liveSelectedCount === 0) return;
		onChange(prompts.map((p) => (selectedKeys.has(p._key) ? { ...p, enabled } : p)));
	};

	const leads = useMemo(() => groupLeads(prompts), [prompts]);
	const addVariant = (row: EditablePrompt) => {
		const lead = leads.get(row.groupId) ?? row;
		onChange(
			insertIntoGroup(prompts, newPromptEntry({ groupId: lead.groupId, tags: lead.tags, country: lead.country })),
		);
	};
	const addTranslations = (drafts: TranslatedDraft[]) =>
		onChange(
			drafts.reduce(
				(rows, draft) => insertIntoGroup(rows, toDraftRow(draft, leads.get(draft.source.groupId))),
				prompts,
			),
		);
	const leadOf = (prompt: EditablePrompt) => {
		const lead = leads.get(prompt.groupId);
		return lead === prompt ? undefined : lead;
	};
	const canGrow = (prompt: EditablePrompt) => !atCapacity && !leadOf(prompt) && prompt.value.trim().length > 0;
	const hasNewPrompt = prompts.some((prompt) => !prompt.id);

	// Live pool usage: other brands' assignments plus whatever is ticked here,
	// so the cap applies before a save rather than being rejected by the server.
	const premiumUsed = premium ? premium.assignedElsewhere + premiumSlotsUsed(prompts) : 0;
	const premiumAtCapacity = premium ? premiumUsed >= premium.total : false;

	const gridCols = gridColsFor({ system: showSystemTags, premium: Boolean(premium), country: Boolean(locales) });

	return (
		<div className="space-y-4">
			{liveSelectedCount > 0 && (
				<SelectionBar count={liveSelectedCount} onSetEnabled={applyEnabledToSelection} onClear={clearSelection} />
			)}

			{premium && (
				<p className="text-sm text-muted-foreground">
					<RichMessage
						message={m.prompts_list_editor_premium_pairings_in_use}
						inputs={{ used: premiumUsed, total: premium.total }}
						tags={{ count: (children) => <span className="font-medium text-foreground">{children}</span> }}
					/>
					{premiumAtCapacity && (
						<>
							{" "}
							<RichMessage
								message={m.prompts_list_editor_unassign_one_to_free_it_up}
								tags={{ billing: (children) => <BillingLink>{children}</BillingLink> }}
							/>
						</>
					)}
				</p>
			)}

			<ColumnHeader
				gridCols={gridCols}
				showSystemTags={showSystemTags}
				premium={premium}
				showCountry={Boolean(locales)}
				allSelected={allSelected}
				onToggleSelectAll={toggleSelectAll}
				disabled={prompts.length === 0}
			/>

			{leading}

			{pendingRows > 0 && <PendingRows count={pendingRows} gridCols={gridCols} />}

			{prompts.length === 0 && pendingRows === 0 ? (
				<div className="border-2 border-dashed border-muted rounded-lg min-h-48 flex items-center justify-center">
					<div className="text-center py-8 text-muted-foreground">
						<Inbox className="h-12 w-12 mx-auto mb-4 opacity-50" />
						<p>{m.common_no_prompts_yet()}</p>
					</div>
				</div>
			) : (
				<div className="space-y-3">
					{prompts.map((prompt, index) => (
						<PromptRow
							key={prompt._key}
							prompt={prompt}
							index={index}
							total={prompts.length}
							update={update}
							remove={remove}
							allTagOptions={allTagOptions}
							showSystemTags={showSystemTags}
							changedKeys={changedKeys}
							premium={premium}
							premiumAtCapacity={premiumAtCapacity}
							gridCols={gridCols}
							selected={selectedKeys.has(prompt._key)}
							onToggleSelect={() => toggleSelect(prompt._key)}
							lead={leadOf(prompt)}
							onAddVariant={variants && canGrow(prompt) ? () => addVariant(prompt) : undefined}
							onTranslate={locales && canGrow(prompt) ? () => translate(prompt) : undefined}
							support={locales?.support}
							detectLanguage={locales?.detectLanguage}
						/>
					))}
				</div>
			)}

			{locales && hasNewPrompt && <NewPromptNote support={locales.support} />}

			<AddControls atCapacity={atCapacity} canAddRow={prompts.length < MAX_PROMPTS} onAdd={add} bulk={bulk} />

			<PromptCount prompts={prompts} />

			{locales && (
				<TranslatePromptsDialog
					open={translation.open && translation.source !== null}
					onOpenChange={(open) => setTranslation((current) => ({ ...current, open }))}
					source={translation.source}
					existing={prompts}
					support={locales.support}
					room={MAX_PROMPTS - filledValues.length}
					translate={locales.translate}
					onTranslated={addTranslations}
				/>
			)}
		</div>
	);
}
