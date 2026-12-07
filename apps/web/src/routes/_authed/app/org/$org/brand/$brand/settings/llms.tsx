/**
 * Which platforms a brand is tracked against, grouped by what each group tells
 * you: a scraped engine shows what a visitor sees, an ungrounded API call shows
 * what a model already believes, and a grounded one shows what it finds and
 * cites. Grounded calls cost roughly ten times an ungrounded one, so in cloud
 * they are metered per prompt instead of picked per brand.
 *
 * Picks are buffered and saved together from the bar at the bottom, matching the
 * prompts editor. The server functions hold the real limits; this page only
 * renders them.
 */

import { IconAlertTriangle, IconArrowUpRight, IconExternalLink } from "@tabler/icons-react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { PROVIDERS_DOCS_URL } from "@workspace/config/constants";
import { getModelMeta } from "@workspace/config/models";
import { PREMIUM_MODELS, PREMIUM_RUNS_PER_DAY, premiumModelLabel } from "@workspace/config/plans";
import { ModelIcon } from "@workspace/ui/brand/model-icon";
import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert";
import { Badge } from "@workspace/ui/components/badge";
import { buttonVariants } from "@workspace/ui/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { cn } from "@workspace/ui/lib/utils";
import { Fragment, type ReactNode, useState } from "react";
import { formatUsd, PlatformList, PlatformPicker, projectSelectionCostUsd } from "@/components/platform-picker";
import { RichMessage } from "@/components/rich-message";
import { UnsavedChangesBar } from "@/components/unsaved-changes-bar";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrandParams, useOrganizationParams } from "@/hooks/use-route-params";
import { groupPlatformOptions, type PlatformGroup, platformGroupCopy } from "@/lib/platform-groups";
import { pageHead } from "@/lib/route-head";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";
import { getModelPickerStateFn, type ModelPickerState, updateEnabledModelsFn } from "@/server/platform-picks";
import { getPremiumPoolFn, type PremiumPool } from "@/server/premium-tracking";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/settings/llms")({
	staticData: { crumb: m.common_llms },
	loader: async ({ context }): Promise<{ picker: ModelPickerState; premium: PremiumPool }> => {
		const [picker, premium] = await Promise.all([
			getModelPickerStateFn({ data: { brandId: context.brandId } }),
			getPremiumPoolFn({ data: { brandId: context.brandId } }),
		]);
		return { picker, premium };
	},
	head: pageHead({ description: m.settings_llms_choose_which_ai_models_this_brand }),
	component: LlmsSettingsPage,
});

function LlmsSettingsPage() {
	const { picker, premium } = Route.useLoaderData();

	return (
		<div className="max-w-6xl space-y-8">
			<div>
				<h1 className="text-3xl font-bold">{m.common_llms()}</h1>
				<p className="text-muted-foreground">{m.settings_llms_your_prompts_are_evaluated_against_these()}</p>
			</div>

			{picker.retiredTargets.length > 0 && <RetiredTargetsAlert targets={picker.retiredTargets} />}

			{picker.editable ? <PlatformGroups picker={picker} /> : <TrackedPlatforms picker={picker} />}

			{premium.available && <PremiumApiPool premium={premium} />}
			{picker.unconfiguredPlatforms.length > 0 && <AddPlatformsCard platforms={picker.unconfiguredPlatforms} />}
		</div>
	);
}

function AlternativesList({ items }: { items: readonly string[] }) {
	const parts = new Intl.ListFormat(getLocale(), { type: "disjunction" }).formatToParts(items);
	return parts.map((part, index) =>
		part.type === "element" ? (
			<code key={part.value} className="font-mono text-xs">
				{part.value}
			</code>
		) : (
			<Fragment key={`${index}-literal`}>{part.value}</Fragment>
		),
	);
}

function RetiredTargetsAlert({ targets }: { targets: ModelPickerState["retiredTargets"] }) {
	return (
		<Alert>
			<IconAlertTriangle />
			<AlertTitle>{m.settings_llms_some_scrape_targets_no_longer_run()}</AlertTitle>
			<AlertDescription>
				<p>
					<RichMessage
						message={m.settings_llms_retired_targets_description}
						inputs={{ variable: "SCRAPE_TARGETS" }}
						tags={{ code: (children) => <code className="font-mono text-xs">{children}</code> }}
					/>
				</p>
				<ul className="list-disc space-y-1 pl-5">
					{targets.map(({ target, reason, replacements }) => (
						<li key={target}>
							<code className="font-mono text-xs">{target}</code>: {reason}{" "}
							<RichMessage
								message={m.settings_llms_replace_it_with_options}
								tags={{ options: () => <AlternativesList items={replacements} /> }}
							/>
						</li>
					))}
				</ul>
				<a href={PROVIDERS_DOCS_URL} target="_blank" rel="noopener noreferrer" className="underline">
					{m.settings_llms_provider_setup_guide()}
				</a>
			</AlertDescription>
		</Alert>
	);
}

function NoPlatformsCard() {
	return (
		<Card>
			<CardHeader>
				<CardTitle>{m.settings_llms_tracked_platforms()}</CardTitle>
			</CardHeader>
			<CardContent>
				<p className="text-sm text-muted-foreground">{m.settings_llms_this_brand_is_not_tracked_on()}</p>
			</CardContent>
		</Card>
	);
}

/** The tiers with no checkboxes, for when there is nothing to decide. */
function TrackedPlatforms({ picker }: { picker: ModelPickerState }) {
	const tracked = new Set(picker.enabledModels);
	const groups = groupPlatformOptions(picker.available.filter((option) => tracked.has(option.model)));

	return (
		<div className="space-y-4">
			{groups.length === 0 ? (
				<NoPlatformsCard />
			) : (
				<PlatformTierCard groups={groups} renderGroup={(group) => <PlatformList options={group.options} />} />
			)}
			{picker.upgradeOptions.length > 0 && <UpgradePanel options={picker.upgradeOptions} />}
		</div>
	);
}

function PlatformTierCard({
	groups,
	renderGroup,
}: {
	groups: PlatformGroup[];
	renderGroup: (group: PlatformGroup) => ReactNode;
}) {
	return (
		<Card className="gap-0 py-0">
			{groups.map((group, index) => (
				<div key={group.id} className={cn("flex flex-col gap-6 py-6", index > 0 && "border-t")}>
					<CardHeader>
						<CardTitle>{group.title}</CardTitle>
						<CardDescription>{group.description}</CardDescription>
					</CardHeader>
					<CardContent>{renderGroup(group)}</CardContent>
				</div>
			))}
		</Card>
	);
}

function PlatformGroups({ picker }: { picker: ModelPickerState }) {
	const brandId = useBrandId();
	const router = useRouter();
	const writeError = useWriteErrorMessage();

	const stored = new Set(picker.enabledModels);
	const [selected, setSelected] = useState<Set<string>>(stored);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const groups = groupPlatformOptions(picker.available);
	const limit = picker.planLimits?.platformPicks ?? null;
	const costBasis = picker.costBasis;
	const spend = costBasis
		? {
				saved: projectSelectionCostUsd(picker.available, stored, costBasis),
				next: projectSelectionCostUsd(picker.available, selected, costBasis),
			}
		: null;
	const overLimit = limit !== null && selected.size > limit;
	const isDirty = selected.size !== stored.size || [...selected].some((m) => !stored.has(m));

	const save = async () => {
		setSaving(true);
		setError(null);
		try {
			await updateEnabledModelsFn({ data: { brandId, models: [...selected] } });
			await router.invalidate();
		} catch (err) {
			setError(writeError(err, m.settings_llms_could_not_save_platform_picks()));
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="space-y-4">
			{/* Self-hosted only: the operator pays these bills, and the figure that
			    decides a pick is what the whole selection costs, not one row of it. */}
			{spend && costBasis && (
				<div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/30 px-4 py-3">
					<p className="text-sm text-muted-foreground">
						{m.settings_llms_estimated_provider_spend({
							enabledPrompts: costBasis.enabledPrompts,
							runsPerDay: costBasis.runsPerDay,
						})}
					</p>
					<Badge variant="secondary" className="font-mono tabular-nums">
						{m.settings_llms_mo({ saved: formatUsd(spend.saved) })}
					</Badge>
				</div>
			)}

			{limit !== null && (
				<div className="flex items-center justify-between gap-3 rounded-md border bg-muted/30 px-4 py-3">
					<p className="text-sm text-muted-foreground">{m.settings_llms_your_plan_tracks_up_to_platforms({ limit })}</p>
					<Badge variant={overLimit ? "destructive" : "secondary"}>
						{m.settings_llms_picks({ size: selected.size, limit })}
					</Badge>
				</div>
			)}

			<PlatformTierCard
				groups={groups}
				renderGroup={(group) => (
					<PlatformPicker
						options={group.options}
						selected={selected}
						onSelectedChange={setSelected}
						limit={limit}
						disabled={saving}
					/>
				)}
			/>

			{picker.upgradeOptions.length > 0 && <UpgradePanel options={picker.upgradeOptions} />}

			{selected.size === 0 && (
				<Alert variant="destructive">
					<AlertDescription>{m.settings_llms_pick_at_least_one_platform_a()}</AlertDescription>
				</Alert>
			)}
			{overLimit && (
				<Alert variant="destructive">
					<AlertDescription>
						{m.settings_llms_that_is_more_than_your_plan({ excess: selected.size - (limit ?? 0) })}
					</AlertDescription>
				</Alert>
			)}

			<UnsavedChangesBar
				isDirty={isDirty && selected.size > 0 && !overLimit}
				isSaving={saving}
				summary={summarizeSelection(selected.size, spend)}
				error={error}
				onSave={save}
				onDiscard={() => {
					setSelected(stored);
					setError(null);
				}}
			/>
		</div>
	);
}

/** What the bar says: how many platforms, and where saving leaves the bill. */
function summarizeSelection(count: number, spend: { saved: number; next: number } | null): string {
	const platforms = m.settings_llms_platform_selected({ count });
	if (!spend) return platforms;
	const amounts = { platforms, next: formatUsd(spend.next), saved: formatUsd(spend.saved) };
	if (spend.next > spend.saved) return m.settings_llms_spend_up(amounts);
	if (spend.next < spend.saved) return m.settings_llms_spend_down(amounts);
	return m.settings_llms_spend_unchanged(amounts);
}

/**
 * What a higher plan would add, in the same tiers as the cards above. A single
 * wrapped sentence of platform names was unreadable once a plan was missing more
 * than a couple, so each name is its own chip and each tier its own row.
 */
function UpgradePanel({ options }: { options: ModelPickerState["upgradeOptions"] }) {
	const organizationParams = useOrganizationParams();
	return (
		<div className="space-y-3 rounded-md border border-dashed p-4">
			<p className="text-sm font-medium">{m.settings_llms_upgrade_to_track_more_platforms()}</p>
			<div className="space-y-2.5">
				{groupPlatformOptions(options).map((group) => (
					<div key={group.id} className="space-y-1.5">
						<p className="text-xs text-muted-foreground">{group.title}</p>
						<div className="flex flex-wrap gap-1.5">
							{group.options.map((option) => (
								<span
									key={option.model}
									className="flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs text-muted-foreground"
								>
									<ModelIcon iconId={getModelMeta(option.model).iconId} className="size-3.5" />
									{getModelMeta(option.model).label}
								</span>
							))}
						</div>
					</div>
				))}
			</div>
			<Link
				to="/app/org/$org/settings/billing"
				params={organizationParams}
				className={buttonVariants({ variant: "outline", size: "sm" })}
			>
				{m.settings_llms_compare_plans()}
				<IconArrowUpRight className="h-4 w-4" />
			</Link>
		</div>
	);
}

/**
 * The premium group in cloud: a grounded call is an allowance rather than a pick,
 * so this card reports the pool and points at the two places that change it —
 * billing for how many slots, the prompts editor for which prompts and models
 * spend them.
 */
function PremiumApiPool({ premium }: { premium: PremiumPool }) {
	const brandParams = useBrandParams();
	const organizationParams = useOrganizationParams();
	const copy = platformGroupCopy("premium");
	const remaining = Math.max(0, premium.total - premium.assigned);

	return (
		<Card>
			<CardHeader>
				<CardTitle className="flex items-center justify-between gap-3">
					<span>{copy.title}</span>
					<Badge variant={remaining === 0 ? "destructive" : "secondary"}>
						{m.settings_llms_pairings({ assigned: premium.assigned, total: premium.total })}
					</Badge>
				</CardTitle>
				<CardDescription>{copy.description}</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="space-y-2">
					{PREMIUM_MODELS.map((model) => (
						<div key={model} className="flex items-center gap-3 rounded-md border p-3">
							<ModelIcon iconId={getModelMeta(model).iconId} className="size-5" />
							<span className="flex-1 text-sm font-medium">{premiumModelLabel(model)}</span>
							<span className="font-mono text-[10px] text-muted-foreground tabular-nums">
								{m.common_day({ PREMIUM_RUNS_PER_DAY })}
							</span>
						</div>
					))}
				</div>

				<p className="text-sm text-muted-foreground">
					{remaining > 0
						? m.settings_llms_of_pairings_still_available_shared_across({ remaining, total: premium.total })
						: m.settings_llms_all_pairings_are_in_use_free({ total: premium.total })}
				</p>

				<div className="flex flex-wrap gap-2">
					<Link
						to="/app/org/$org/brand/$brand/settings/prompts"
						params={brandParams}
						className={buttonVariants({ variant: "outline", size: "sm" })}
					>
						{m.settings_llms_choose_prompts()}
					</Link>
					<Link
						to="/app/org/$org/settings/billing"
						params={organizationParams}
						className={buttonVariants({ variant: "ghost", size: "sm" })}
					>
						{m.settings_llms_change_how_many()}
						<IconArrowUpRight className="h-4 w-4" />
					</Link>
				</div>
			</CardContent>
		</Card>
	);
}

/**
 * Self-hosted only: what else Elmo can track, and which provider account each
 * one needs. The provider status workflow exercises every suggested combination.
 *
 * Scrapers and direct APIs are separate columns because they are not
 * interchangeable — Perplexity through BrightData returns the surface a visitor
 * sees, while Perplexity through OpenRouter returns the model's own answer. A
 * single list of provider names hid that choice.
 */
const PROVIDER_COLUMNS = [
	{
		access: "scraped",
		get header() {
			return m.settings_llms_scrapers();
		},
	},
	{
		access: "api",
		get header() {
			return m.settings_llms_direct_apis();
		},
	},
] as const;

const PROVIDER_GRID = "grid grid-cols-[minmax(7rem,1fr)_1.5fr_1fr] gap-x-4";

function AddPlatformsCard({ platforms }: { platforms: ModelPickerState["unconfiguredPlatforms"] }) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>{m.settings_llms_track_more_platforms()}</CardTitle>
				<CardDescription>
					<RichMessage
						message={m.settings_llms_add_platforms_description}
						inputs={{ variable: "SCRAPE_TARGETS" }}
						tags={{ code: (children) => <code className="font-mono text-xs">{children}</code> }}
					/>
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				<div className={`${PROVIDER_GRID} gap-y-2 border-b pb-2 text-xs font-medium text-muted-foreground`}>
					<span>{m.settings_llms_platform()}</span>
					{PROVIDER_COLUMNS.map((column) => (
						<span key={column.access}>{column.header}</span>
					))}
				</div>
				<div className="divide-y">
					{platforms.map((platform) => (
						<div key={platform.model} className={`${PROVIDER_GRID} items-start gap-y-1 py-2`}>
							<span className="flex items-center gap-2 text-sm font-medium">
								<ModelIcon iconId={getModelMeta(platform.model).iconId} className="size-4 shrink-0" />
								<span className="truncate">{getModelMeta(platform.model).label}</span>
							</span>
							{PROVIDER_COLUMNS.map((column) => (
								<ProviderLinks
									key={column.access}
									providers={platform.providers.filter((provider) => provider.access === column.access)}
								/>
							))}
						</div>
					))}
				</div>
				<a
					href={PROVIDERS_DOCS_URL}
					target="_blank"
					rel="noopener noreferrer"
					className={buttonVariants({ variant: "outline", size: "sm" })}
				>
					{m.settings_llms_provider_setup_guide()}
					<IconExternalLink className="h-4 w-4" />
				</a>
			</CardContent>
		</Card>
	);
}

/** A cell's providers, or a dash when a platform can't be reached that way. */
function ProviderLinks({ providers }: { providers: ModelPickerState["unconfiguredPlatforms"][number]["providers"] }) {
	if (providers.length === 0) return <span className="text-sm text-muted-foreground">—</span>;

	return (
		<span className="flex flex-wrap gap-x-2 gap-y-1">
			{providers.map((provider) => (
				<a
					key={provider.id}
					href={provider.docsUrl}
					target="_blank"
					rel="noopener noreferrer"
					className="text-sm text-muted-foreground underline decoration-dotted hover:text-foreground"
				>
					{provider.name}
				</a>
			))}
		</span>
	);
}
