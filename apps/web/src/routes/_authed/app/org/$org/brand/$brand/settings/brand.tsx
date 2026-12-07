import { IconInfoCircle } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { brandSegment, brandSlugPrefix, normalizeSlug } from "@workspace/lib/app-urls";
import { cleanAndValidateDomain, validateAdditionalDomain } from "@workspace/lib/citations/domain-categories";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { TagsInput } from "@workspace/ui/components/tags-input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { useCallback, useState } from "react";
import { CountrySelect } from "@/components/country-picker";
import { SlugField } from "@/components/slug-field";
import { WriteErrorMessage } from "@/components/write-error-message";
import { useBrand } from "@/hooks/use-brands";
import { citationKeys } from "@/hooks/use-citations";
import { dashboardKeys } from "@/hooks/use-dashboard-summary";
import { useOrganization, useOrganizationsChanged } from "@/hooks/use-organizations";
import { useBrandParams } from "@/hooks/use-route-params";
import { pageHead } from "@/lib/route-head";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages.js";
import { updateBrandFn } from "@/server/brands";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/settings/brand")({
	staticData: { crumb: m.common_brand },
	head: pageHead({ title: m.settings_brand_settings, description: m.settings_manage_your_brand_name_and_website_2 }),
	component: BrandSettingsPage,
});

function BrandSettingsPage() {
	const { data: brand, isLoading, refetch: refetchBrand } = useBrand();
	const queryClient = useQueryClient();
	const organization = useOrganization();
	const organizationsChanged = useOrganizationsChanged();
	const brandParams = useBrandParams();
	const navigate = useNavigate();
	const writeError = useWriteErrorMessage();
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [error, setError] = useState("");
	const [success, setSuccess] = useState("");
	const [additionalDomains, setAdditionalDomains] = useState<string[]>([]);
	const [aliases, setAliases] = useState<string[]>([]);
	const [slug, setSlug] = useState("");
	const [country, setCountry] = useState<string | null>(null);

	// Reseed the fields when the brand changes server-side, without discarding
	// whatever is being typed in between.
	const [seededFrom, setSeededFrom] = useState<Date | null>(null);
	if (brand && brand.updatedAt !== seededFrom) {
		setSeededFrom(brand.updatedAt);
		setAdditionalDomains(brand.additionalDomains || []);
		setAliases(brand.aliases || []);
		setSlug(brandSegment(brand));
		setCountry(brand.country);
	}

	const validateDomain = useCallback(
		(val: string, current: string[]) => validateAdditionalDomain(val, [brand?.website, ...current]),
		[brand?.website],
	);
	const handleAliasesChange = useCallback((values: string[]) => setAliases(values), []);

	if (isLoading) {
		return (
			<div className="space-y-6">
				<div>
					<h1 className="text-3xl font-bold">{m.common_brand()}</h1>
					<p className="text-muted-foreground">{m.common_loading()}</p>
				</div>
			</div>
		);
	}

	if (!brand) {
		return (
			<div className="space-y-6">
				<div>
					<h1 className="text-3xl font-bold">{m.common_brand()}</h1>
					<p className="text-destructive">{m.common_brand_not_found()}</p>
				</div>
			</div>
		);
	}

	const currentSlug = brandSegment(brand);

	const handleSubmit = async (formData: FormData) => {
		setIsSubmitting(true);
		setError("");
		setSuccess("");

		try {
			const name = formData.get("name") as string;
			const website = formData.get("website") as string;

			const nextSlug = normalizeSlug(slug);
			const slugMoved = nextSlug !== currentSlug;
			await updateBrandFn({
				data: {
					brandId: brand.id,
					name,
					website,
					...(slugMoved && { slug: nextSlug }),
					additionalDomains,
					aliases,
					...(country && { country }),
				},
			});

			// Domain/alias changes affect citation categorization and mention detection
			queryClient.invalidateQueries({ queryKey: citationKeys.all });
			queryClient.invalidateQueries({ queryKey: dashboardKeys.all });

			setSuccess(m.settings_brand_details_updated_successfully());
			await refetchBrand();
			await organizationsChanged(
				slugMoved
					? () =>
							navigate({
								to: "/app/org/$org/brand/$brand/settings/brand",
								params: { ...brandParams, brand: nextSlug },
								replace: true,
							})
					: undefined,
			);
		} catch (err) {
			setError(writeError(err, m.settings_failed_to_save_the_brand()));
		} finally {
			setIsSubmitting(false);
		}
	};

	return (
		<div className="space-y-6 max-w-2xl">
			<div>
				<h1 className="text-3xl font-bold">{m.common_brand()}</h1>
				<p className="text-muted-foreground">{m.settings_manage_your_brand_name_and_website()}</p>
			</div>

			<form action={handleSubmit} className="space-y-6">
				<div className="space-y-4">
					<div className="space-y-2">
						<Label htmlFor="name">{m.common_brand_name()}</Label>
						<Input
							id="name"
							name="name"
							type="text"
							placeholder={m.common_brand_name()}
							defaultValue={brand.name}
							required
							disabled={isSubmitting}
						/>
						<p className="text-xs text-muted-foreground">{m.settings_enter_your_brands_name()}</p>
					</div>

					<SlugField
						id="brand-slug"
						label={m.settings_brand_slug()}
						prefix={brandSlugPrefix(organization)}
						value={slug}
						onChange={setSlug}
						disabled={isSubmitting}
					/>

					<div className="space-y-2">
						<Label htmlFor="website">{m.common_website()}</Label>
						<Input
							id="website"
							name="website"
							type="text"
							placeholder={"example.com"}
							defaultValue={brand.website}
							required
							disabled={isSubmitting}
						/>
						<p className="text-xs text-muted-foreground">{m.settings_your_brands_primary_website()}</p>
					</div>

					<div className="space-y-2">
						<Label className="flex items-center gap-1.5">
							{m.settings_additional_domains()}
							<Tooltip>
								<TooltipTrigger render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />} />
								<TooltipContent className="max-w-xs text-xs font-normal">
									{m.settings_other_domains_your_brand_owns_like()}
								</TooltipContent>
							</Tooltip>
						</Label>
						<TagsInput
							value={additionalDomains}
							onValueChange={setAdditionalDomains}
							placeholder={m.common_add_domain()}
							pasteSplitter={/[\n,\t]+/}
							searchPlaceholder={m.common_add_domain()}
							maxItems={10}
							normalizeValue={(raw) => cleanAndValidateDomain(raw) ?? raw.trim()}
							onValidate={validateDomain}
						/>
					</div>

					<div className="space-y-2">
						<Label className="flex items-center gap-1.5">
							{m.settings_brand_aliases()}
							<Tooltip>
								<TooltipTrigger render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />} />
								<TooltipContent className="max-w-xs text-xs font-normal">
									{m.settings_alternative_names_for_your_brand_sub()} <strong>{m.common_future()}</strong>{" "}
									{m.settings_prompt_runs_only_does_not_apply()}
								</TooltipContent>
							</Tooltip>
						</Label>
						<TagsInput
							value={aliases}
							onValueChange={handleAliasesChange}
							placeholder={m.common_add_alias()}
							searchPlaceholder={m.common_add_alias()}
							maxItems={10}
						/>
					</div>

					{country && (
						<div className="space-y-2">
							<Label htmlFor="default-country" className="flex items-center gap-1.5">
								Default Country
								<Tooltip>
									<TooltipTrigger
										render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />}
									/>
									<TooltipContent className="max-w-xs text-xs font-normal">
										The country your prompts are asked from by default. You can choose a different one for any prompt. A
										model that can't be asked from a specific country answers from its usual location.
									</TooltipContent>
								</Tooltip>
							</Label>
							<CountrySelect
								id="default-country"
								value={country}
								onChange={(next) => next && setCountry(next)}
								disabled={isSubmitting}
								className="w-60"
							/>
						</div>
					)}
				</div>

				{error && (
					<div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md">
						<WriteErrorMessage message={error} />
					</div>
				)}
				{success && <div className="text-sm text-green-600 bg-green-50 p-3 rounded-md">{success}</div>}

				<div className="flex gap-2">
					<Button type="submit" disabled={isSubmitting} className="cursor-pointer">
						{isSubmitting ? m.settings_saving() : m.settings_save_changes()}
					</Button>
				</div>
			</form>
		</div>
	);
}
