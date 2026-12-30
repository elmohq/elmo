/**
 * "Who do the AI engines mention instead of you?" A leaderboard of competitor
 * mention rates next to the brand's own, with the brand's overall share, a
 * donut of top competitors, and share of voice over time.
 */
import { createFileRoute } from "@tanstack/react-router";
import { Badge } from "@workspace/ui/components/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { TooltipProvider } from "@workspace/ui/components/tooltip";
import { ColHead } from "@/components/col-head";
import { CompanyTrendChart } from "@/components/company-trend-chart";
import { ALL_MODELS_VALUE, FilterBar } from "@/components/filter-bar";
import { FilterSection, PageHeader } from "@/components/page-header";
import { ShareOfVoiceDonut } from "@/components/share-of-voice-donut";
import { SiteIcon } from "@/components/site-icon";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBrand } from "@/hooks/use-brands";
import { useListFilters } from "@/hooks/use-list-filters";
import { usePromptsSummary } from "@/hooks/use-prompts-summary";
import { useCompetitiveLandscape, useShareOfVoice } from "@/hooks/use-share-of-voice";
import { useSiteIcons } from "@/hooks/use-site-icons";
import { useCompanyColors } from "@/lib/company-colors";
import { chartedCompanies, type Landscape } from "@/lib/landscape";
import { METRIC_META } from "@/lib/overview-metrics";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";
import type { ShareOfVoiceEntry } from "@/server/analysis";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/share-of-voice")({
	staticData: { crumb: m.share_of_voice },
	head: pageHead({ description: m.see_how_often_ai }),
	component: ShareOfVoicePage,
});

const formatPct = (share: number) => `${Math.round(share * 100)}%`;

const TIPS = {
	mentions: m.number_of_runs_in,
	share: m.this_brands_share_of,
	prompts: m.number_of_distinct_prompts,
};

function ShareOfVoiceOverview({
	entries,
	landscape,
	landscapeFailed,
	colors,
	domainFor,
}: {
	entries: ShareOfVoiceEntry[];
	landscape?: Landscape;
	landscapeFailed: boolean;
	colors: Map<string, string>;
	domainFor: (name: string) => string | undefined;
}) {
	const hasMentions = entries.some((e) => e.mentions > 0);
	const trends = landscape ? chartedCompanies(landscape, "share") : [];
	const hasTrend = trends.some((c) => c.series.share.some((share) => share !== null));

	return (
		<div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
			<Card>
				<CardHeader>
					<CardTitle>{m.share_of_voice()}</CardTitle>
				</CardHeader>
				<CardContent>
					{hasMentions ? (
						<ShareOfVoiceDonut entries={entries} colors={colors} domainFor={domainFor} />
					) : (
						<p className="py-8 text-center text-sm text-muted-foreground">{m.no_latest_answers_mention_companies()}</p>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>{m.share_of_voice_trends()}</CardTitle>
				</CardHeader>
				<CardContent>
					{landscape && !hasTrend ? (
						<p className="py-8 text-center text-sm text-muted-foreground">{m.no_answers_mention_companies()}</p>
					) : landscape ? (
						<CompanyTrendChart
							dates={landscape.dates}
							companies={trends.map((c) => ({
								name: c.name,
								isBrand: c.isBrand,
								color: colors.get(c.name) ?? "#94a3b8",
								values: c.series.share,
							}))}
							format={METRIC_META.share.format}
							height={220}
						/>
					) : landscapeFailed ? (
						<p className="py-8 text-center text-sm text-muted-foreground">{m.couldnt_load_trends_right()}</p>
					) : (
						<Skeleton className="h-[250px] w-full" />
					)}
				</CardContent>
			</Card>
		</div>
	);
}

function ShareOfVoicePage() {
	const brandId = useBrandId();
	const { model, lookback, tags, countries, languages } = useListFilters();

	const { data: brand } = useBrand(brandId);
	const { domainFor } = useSiteIcons(brandId);
	const trackedTargets = brand?.trackedTargets ?? [];
	const modelParam = model === ALL_MODELS_VALUE ? undefined : model;

	const { data: promptsSummary } = usePromptsSummary(brandId, { lookback, model: modelParam });
	const availableTags = promptsSummary?.availableTags ?? [];

	const { data, isLoading } = useShareOfVoice(brandId, { lookback, model: modelParam, tags, countries, languages });
	const { data: landscape, error: landscapeError } = useCompetitiveLandscape(brandId, {
		lookback,
		model: modelParam,
		tags,
		countries,
		languages,
	});
	const colors = useCompanyColors(landscape, data?.entries);

	const infoContent = (
		<>
			<p className="mb-2">{m.share_of_voice_is_how()}</p>
			<p>{m.competitors_are_ones_you()}</p>
		</>
	);

	const maxMentions = data?.entries.reduce((m, e) => Math.max(m, e.mentions), 0) ?? 0;

	let content: React.ReactNode;
	if (isLoading && !data) {
		content = (
			<Card>
				<CardHeader>
					<Skeleton className="h-6 w-48" />
				</CardHeader>
				<CardContent className="space-y-4">
					<Skeleton className="h-4 w-3/4" />
					<Skeleton className="h-4 w-2/3" />
					<Skeleton className="h-4 w-1/2" />
				</CardContent>
			</Card>
		);
	} else if (!data || data.totalRuns === 0 || data.entries.length === 0) {
		content = (
			<Card>
				<CardContent className="pt-6">
					<div className="text-muted-foreground text-center py-8">{m.no_mention_data_yet()}</div>
				</CardContent>
			</Card>
		);
	} else {
		content = (
			<TooltipProvider delay={150}>
				<ShareOfVoiceOverview
					entries={data.entries}
					landscape={landscape}
					landscapeFailed={!!landscapeError && !landscape}
					colors={colors}
					domainFor={domainFor}
				/>

				<Card>
					<CardHeader>
						<CardTitle>{m.share_of_voice_leaderboard()}</CardTitle>
					</CardHeader>
					<CardContent>
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead className="w-10 max-sm:w-8">#</TableHead>
									<TableHead>{m.brand()}</TableHead>
									<TableHead className="text-right max-sm:hidden">
										<ColHead label={m.mentions()} tip={TIPS.mentions()} right />
									</TableHead>
									<TableHead className="w-[34%] max-sm:w-24">
										<ColHead label={m.share()} tip={TIPS.share()} />
									</TableHead>
									<TableHead className="text-right max-sm:hidden">
										<ColHead label={m.prompts()} tip={TIPS.prompts()} right />
									</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{data.entries.map((e, i) => (
									<TableRow key={e.name} className={e.isBrand ? "bg-muted/40" : undefined}>
										<TableCell className="text-muted-foreground tabular-nums">{i + 1}</TableCell>
										<TableCell className="font-medium">
											<span className="flex items-center gap-2">
												<SiteIcon domain={domainFor(e.name)} size="md" />
												{/* Capped on phones so the share bars keep their room. */}
												<span className="truncate max-sm:max-w-24">{e.name}</span>
												{e.isBrand && (
													<Badge variant="secondary" className="text-xs">
														{m.you()}
													</Badge>
												)}
											</span>
										</TableCell>
										<TableCell className="text-right tabular-nums max-sm:hidden">
											{e.mentions.toLocaleString(getLocale())}
										</TableCell>
										<TableCell>
											<div className="flex items-center gap-2">
												<div className="bg-muted h-2 w-full overflow-hidden rounded-full max-[380px]:hidden">
													<div
														className="h-full rounded-full"
														style={{
															width: `${maxMentions > 0 ? (e.mentions / maxMentions) * 100 : 0}%`,
															backgroundColor: colors.get(e.name) ?? "#cbd5e1",
														}}
													/>
												</div>
												<span className="tabular-nums text-sm text-muted-foreground w-10 text-right">
													{formatPct(e.share)}
												</span>
											</div>
										</TableCell>
										<TableCell className="text-right tabular-nums text-muted-foreground max-sm:hidden">
											{e.prompts}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</CardContent>
				</Card>
			</TooltipProvider>
		);
	}

	return (
		<PageHeader title={m.share_of_voice()} subtitle={m.how_often_ai_engines()} infoContent={infoContent}>
			<FilterSection>
				<FilterBar availableTags={availableTags} trackedTargets={trackedTargets} showSearch={false} showModelSelector />
			</FilterSection>
			<div className="space-y-6">{content}</div>
		</PageHeader>
	);
}
