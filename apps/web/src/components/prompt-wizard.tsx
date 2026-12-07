/**
 * Single-step onboarding wizard.
 *
 * One LLM call returns brand info, competitors, and prompts for review before
 * saving.
 */

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { cleanAndValidateDomain, validateAdditionalDomain } from "@workspace/lib/citations/domain-categories";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Separator } from "@workspace/ui/components/separator";
import { Spinner } from "@workspace/ui/components/spinner";
import { TagsInput } from "@workspace/ui/components/tags-input";
import { AlertCircle, Play, Rocket } from "lucide-react";
import { memo, useCallback, useMemo, useState } from "react";
import { type CompetitorEntry, CompetitorsEditor, newCompetitorEntry } from "@/components/competitors-editor";
import { type EditablePrompt, newPromptEntry, PromptsListEditor } from "@/components/prompts-list-editor";
import { RichMessage } from "@/components/rich-message";
import { WriteErrorMessage } from "@/components/write-error-message";
import { brandKeys, useBrand } from "@/hooks/use-brands";
import { citationKeys } from "@/hooks/use-citations";
import { dashboardKeys } from "@/hooks/use-dashboard-summary";
import { usePolledBrandJob } from "@/hooks/use-polled-brand-job";
import { promptsSummaryKeys } from "@/hooks/use-prompts-summary";
import { trackEvent } from "@/lib/posthog";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages.js";
import {
	cancelAnalyzeBrandFn,
	getAnalyzeBrandStatusFn,
	startAnalyzeBrandFn,
	updateOnboardedBrandFn,
} from "@/server/onboarding";

interface PromptWizardProps {
	onComplete: () => void;
}

interface WizardData {
	brandName: string;
	website: string;
	additionalDomains: string[];
	aliases: string[];
	competitors: CompetitorEntry[];
	prompts: EditablePrompt[];
}

const DOMAIN_PASTE_SPLITTER = /[\n,\t]+/;
const normalizeDomain = (raw: string) => cleanAndValidateDomain(raw) ?? raw.trim();

const EditableTagsInput = memo(
	({
		items,
		onValueChange,
		placeholder = m.prompt_wizard_add_item(),
		maxItems = 10,
		normalizeValue,
		pasteSplitter,
		onValidate,
	}: {
		items: string[];
		onValueChange: (value: string[]) => void;
		placeholder?: string;
		maxItems?: number;
		normalizeValue?: (raw: string) => string;
		pasteSplitter?: RegExp;
		onValidate?: (value: string, current: string[]) => true | string;
	}) => (
		<div className="space-y-2">
			<TagsInput
				value={items}
				onValueChange={onValueChange}
				placeholder={placeholder}
				searchPlaceholder={placeholder}
				maxItems={maxItems}
				normalizeValue={normalizeValue}
				pasteSplitter={pasteSplitter}
				onValidate={onValidate}
			/>
			<p className="text-xs text-muted-foreground">
				<RichMessage
					message={items.length >= maxItems ? m.prompt_wizard_items_at_capacity : m.prompt_wizard_items_entered_count}
					inputs={{ count: items.length, max: maxItems }}
					tags={{ count: (children) => <strong>{children}</strong> }}
				/>
			</p>
		</div>
	),
);
EditableTagsInput.displayName = "EditableTagsInput";

export default function PromptWizard({ onComplete }: PromptWizardProps) {
	const { data: brand } = useBrand();
	const queryClient = useQueryClient();
	const router = useRouter();
	const writeError = useWriteErrorMessage();
	const [reviewing, setReviewing] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [submitError, setSubmitError] = useState<string | null>(null);
	const [isSaving, setIsSaving] = useState(false);
	const [data, setData] = useState<WizardData>({
		brandName: "",
		website: "",
		additionalDomains: [],
		aliases: [],
		competitors: [],
		prompts: [],
	});

	const brandId = brand?.id;

	const analysis = usePolledBrandJob({
		queryKey: ["analyze-brand", brandId],
		start: () => {
			if (!brand?.id || !brand.website) throw new Error("Brand isn't loaded yet.");
			return startAnalyzeBrandFn({ data: { brandId: brand.id, website: brand.website, brandName: brand.name } });
		},
		poll: () => getAnalyzeBrandStatusFn({ data: { brandId: brandId! } }),
		cancel: () => cancelAnalyzeBrandFn({ data: { brandId: brandId! } }),
		onDone: ({ suggestion }) => {
			const website = brand?.website || suggestion.website || "";
			const additionalDomains: string[] = [];
			for (const domain of suggestion.additionalDomains) {
				if (validateAdditionalDomain(domain, [website, ...additionalDomains]) === true) {
					additionalDomains.push(domain);
				}
			}
			setData({
				brandName: suggestion.brandName || brand?.name || "",
				website,
				additionalDomains,
				aliases: suggestion.aliases,
				competitors: suggestion.competitors.map((c) =>
					newCompetitorEntry({
						name: c.name,
						domains: c.domains,
						aliases: c.aliases,
						expanded: false,
					}),
				),
				prompts: suggestion.suggestedPrompts.map((p) =>
					newPromptEntry({ value: p.prompt, tags: p.tags, enabled: true }),
				),
			});
			setReviewing(true);
			trackEvent("onboarding_analyzed", {
				competitor_count: suggestion.competitors.length,
				prompt_count: suggestion.suggestedPrompts.length,
			});
		},
		onError: setError,
		startErrorFallback: m.prompt_wizard_analysis_failed(),
		timeoutMessage: m.prompt_wizard_brand_analysis_timed_out_please_try(),
	});

	const handleAnalyze = () => {
		if (!brand?.website || !brand?.id) return;
		setError(null);
		analysis.run();
	};

	const updateBrandName = useCallback((brandName: string) => setData((p) => ({ ...p, brandName })), []);
	const updateWebsite = useCallback((website: string) => setData((p) => ({ ...p, website })), []);
	const updateAliases = useCallback((aliases: string[]) => setData((p) => ({ ...p, aliases })), []);
	const updateAdditionalDomains = useCallback(
		(additionalDomains: string[]) => setData((p) => ({ ...p, additionalDomains })),
		[],
	);
	const updateCompetitors = useCallback(
		(competitors: CompetitorEntry[]) => setData((p) => ({ ...p, competitors })),
		[],
	);
	const updatePrompts = useCallback((prompts: EditablePrompt[]) => setData((p) => ({ ...p, prompts })), []);

	const validateDomain = useCallback(
		(val: string, current: string[]) =>
			validateAdditionalDomain(val, [data.website.trim() || brand?.website, ...current]),
		[data.website, brand?.website],
	);

	const previewCounts = useMemo(() => {
		const enabled = data.prompts.filter((p) => p.enabled && p.value.trim().length > 0).length;
		return { totalNew: enabled };
	}, [data.prompts]);

	const handleSubmit = useCallback(async () => {
		if (!brand?.id) return;
		setSubmitError(null);
		setIsSaving(true);
		try {
			const competitorsPayload = data.competitors
				.filter((c) => c.name.trim() && c.domains.some((d) => d.trim()))
				.map((c) => ({
					name: c.name.trim(),
					domains: c.domains.filter((d) => d.trim()),
					aliases: c.aliases,
				}));

			const promptsPayload = data.prompts
				.filter((p) => p.enabled && p.value.trim())
				.map((p) => ({ value: p.value.trim(), tags: p.tags, enabled: true }));

			await updateOnboardedBrandFn({
				data: {
					brandId: brand.id,
					brandName: data.brandName.trim() || brand.name,
					website: data.website.trim() || brand.website,
					additionalDomains: data.additionalDomains,
					aliases: data.aliases,
					competitors: competitorsPayload,
					prompts: promptsPayload,
				},
			});

			trackEvent("wizard_completed", {
				prompts_created: promptsPayload.length,
				competitors_created: competitorsPayload.length,
				skipped: false,
			});

			// Deployments without an onboardingRedirectUrlTemplate (e.g. local mode) skip the full reload, so caches fetched while !onboarded must be busted explicitly.
			queryClient.invalidateQueries({ queryKey: brandKeys.all });
			queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
			queryClient.invalidateQueries({ queryKey: citationKeys.all });
			queryClient.invalidateQueries({ queryKey: promptsSummaryKeys.all });
			// The $brand route loader feeds `brand` into AppSidebar; invalidate it so the sidebar picks up onboarded=true.
			await router.invalidate();

			onComplete();
		} catch (err) {
			setSubmitError(writeError(err, m.prompt_wizard_failed_to_save()));
		} finally {
			setIsSaving(false);
		}
	}, [brand, data, queryClient, router, onComplete, writeError]);

	if (!reviewing) {
		return (
			<div className="max-w-2xl mx-auto space-y-3">
				<p className="text-sm text-muted-foreground">
					<RichMessage
						message={m.prompt_wizard_well_analyze_website}
						inputs={{ website: brand?.website ?? "" }}
						tags={{ website: (children) => <strong>{children}</strong> }}
					/>
				</p>
				{error && (
					<div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-800">
						<AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
						<span>
							<WriteErrorMessage message={error} />
						</span>
					</div>
				)}
				<div className="flex items-center gap-2">
					<Button
						onClick={handleAnalyze}
						disabled={analysis.running}
						className="flex items-center gap-2 cursor-pointer"
					>
						{analysis.running ? (
							<>
								<Spinner /> {m.prompt_wizard_analyzing_brand()}
							</>
						) : (
							<>
								<Play className="h-4 w-4" /> {m.prompt_wizard_analyze_brand()}
							</>
						)}
					</Button>
					{analysis.running && (
						<Button variant="outline" onClick={analysis.cancel} className="cursor-pointer">
							{m.common_cancel()}
						</Button>
					)}
				</div>
			</div>
		);
	}

	return (
		<div className="max-w-2xl mx-auto space-y-6">
			<div className="space-y-2">
				<h2 className="text-2xl font-bold">{m.prompt_wizard_brand_details()}</h2>
				<p className="text-muted-foreground">{m.prompt_wizard_confirm_the_brand_identity_additional_domains()}</p>
				<div className="space-y-3">
					<div>
						<p className="text-xs text-muted-foreground">{m.prompt_wizard_brand_name()}</p>
						<Input
							value={data.brandName}
							onChange={(e) => updateBrandName(e.target.value)}
							placeholder={m.prompt_wizard_brand_name()}
						/>
					</div>
					<div>
						<p className="text-xs text-muted-foreground">{m.prompt_wizard_website_url()}</p>
						<Input
							type="url"
							value={data.website}
							onChange={(e) => updateWebsite(e.target.value)}
							placeholder="https://example.com"
						/>
					</div>
					<div>
						<p className="text-xs text-muted-foreground">{m.prompt_wizard_additional_domains()}</p>
						<EditableTagsInput
							items={data.additionalDomains}
							onValueChange={updateAdditionalDomains}
							placeholder={m.common_add_domain()}
							maxItems={10}
							normalizeValue={normalizeDomain}
							pasteSplitter={DOMAIN_PASTE_SPLITTER}
							onValidate={validateDomain}
						/>
					</div>
					<div>
						<p className="text-xs text-muted-foreground">{m.common_aliases()}</p>
						<EditableTagsInput
							items={data.aliases}
							onValueChange={updateAliases}
							placeholder={m.common_add_alias()}
							maxItems={10}
						/>
					</div>
				</div>
			</div>

			<Separator />

			<div className="space-y-3">
				<div>
					<h2 className="text-2xl font-bold">{m.common_competitors()}</h2>
					<p className="text-muted-foreground">{m.prompt_wizard_companies_you_want_tracked_alongside_your()}</p>
				</div>
				<CompetitorsEditor competitors={data.competitors} onChange={updateCompetitors} disabled={isSaving} />
			</div>

			<Separator />

			<div className="space-y-3">
				<div>
					<h2 className="text-2xl font-bold">{m.common_prompts()}</h2>
					<p className="text-muted-foreground">{m.prompt_wizard_pick_which_ai_tracking_prompts_to()}</p>
				</div>
				<PromptsListEditor prompts={data.prompts} onChange={updatePrompts} showSystemTags={false} />
			</div>

			{submitError && (
				<div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
					<AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
					<div className="text-sm">
						<WriteErrorMessage message={submitError} />
					</div>
				</div>
			)}

			<Button
				onClick={handleSubmit}
				disabled={isSaving || previewCounts.totalNew === 0}
				className="flex items-center gap-2 cursor-pointer"
			>
				{isSaving ? (
					<>
						<Spinner /> {m.common_saving()}
					</>
				) : (
					<>
						<Rocket className="h-4 w-4" />{" "}
						{m.prompt_wizard_start_tracking_new_prompts({ totalNew: previewCounts.totalNew })}
					</>
				)}
			</Button>
		</div>
	);
}
