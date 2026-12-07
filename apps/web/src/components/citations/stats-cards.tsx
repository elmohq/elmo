import { IconInfoCircle } from "@tabler/icons-react";
import { Card, CardContent, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";

function StatCard({
	title,
	tooltip,
	value,
	className,
}: {
	title: string;
	tooltip: React.ReactNode;
	value: React.ReactNode;
	className?: string;
}) {
	return (
		<Card className={cn("flex flex-col", className)}>
			<CardHeader className="gap-0">
				<CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1.5">
					{title}
					<Tooltip>
						<TooltipTrigger render={<IconInfoCircle className="h-3.5 w-3.5 cursor-help" />} />
						<TooltipContent className="max-w-xs text-sm font-normal">{tooltip}</TooltipContent>
					</Tooltip>
				</CardTitle>
			</CardHeader>
			<CardContent className="flex-1 flex items-center">
				<div className="text-2xl sm:text-3xl lg:text-4xl font-bold">{value}</div>
			</CardContent>
		</Card>
	);
}

export function CitationStatsCards({
	brandShare,
	uniqueDomains,
	totalCitations,
}: {
	brandShare: number;
	uniqueDomains: number;
	totalCitations: number;
}) {
	return (
		<div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
			<StatCard
				title={m.citations_stats_cards_brand_citation_share()}
				className="col-span-2 sm:col-span-1"
				tooltip={m.citations_stats_cards_the_percentage_of_all_citations_that()}
				value={`${brandShare}%`}
			/>
			<StatCard
				title={m.citations_stats_cards_unique_domains()}
				tooltip={m.citations_stats_cards_the_number_of_distinct_domains_cited()}
				value={uniqueDomains.toLocaleString(getLocale())}
			/>
			{/* Kept deliberately simple: the user doesn't need the Google AI Mode
			    search/shopping nuance. Those surfaces aren't citations in the
			    traditional sense (they point back into Google's own product/search
			    results, not an external domain w.r.t. the model), so they're
			    excluded from this count and broken out in the Google Shopping card. */}
			<StatCard
				title={m.citations_stats_cards_total_citations()}
				tooltip={m.citations_stats_cards_the_total_external_websites_cited_by()}
				value={totalCitations.toLocaleString(getLocale())}
			/>
		</div>
	);
}
