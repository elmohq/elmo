import { IconInfoCircle } from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Label } from "@workspace/ui/components/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select";
import { Separator } from "@workspace/ui/components/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { useId, useState } from "react";
import { getCategoryColorClass, getCategoryLabel } from "@/components/citations/shared";
import { ListPagination, usePagedList } from "@/components/list-pagination";
import { RichMessage } from "@/components/rich-message";
import { SiteIcon } from "@/components/site-icon";
import { type CitationFilters, useOutreachTargets } from "@/hooks/use-citations";
import { DEFAULT_MINIMUM_CITATIONS, MINIMUM_CITATIONS_OPTIONS, type OutreachTargets } from "@/lib/outreach-targets";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";
import type { OutreachTargetItem } from "@/server/citations";

const PAGE_SIZE = 10;

/** Loads apart from the rest of the page, so joining citations to mentions never holds the page up. */
export function RemoteOutreachTargetsCard({
	source,
	onDomainSelect,
}: {
	source?: { brandId: string; filters?: CitationFilters };
	onDomainSelect?: (domain: string) => void;
}) {
	const [minCitations, setMinCitations] = useState(DEFAULT_MINIMUM_CITATIONS);
	const query = useOutreachTargets(source, minCitations);
	if (!query.data || query.data.targets.length + query.data.belowMinimum === 0) return null;
	return (
		<div className={`transition-opacity ${query.isPlaceholderData ? "opacity-60" : ""}`}>
			<OutreachTargetsCard
				outreach={query.data}
				minCitations={minCitations}
				onMinCitationsChange={setMinCitations}
				onDomainSelect={onDomainSelect}
			/>
		</div>
	);
}

function OutreachTargetsCard({
	outreach,
	minCitations,
	onMinCitationsChange,
	onDomainSelect,
}: {
	outreach: OutreachTargets<OutreachTargetItem>;
	minCitations: number;
	onMinCitationsChange: (minCitations: number) => void;
	onDomainSelect?: (domain: string) => void;
}) {
	const { targets, belowMinimum, competitorOwned } = outreach;
	const { page, setPage, pageItems, totalItems } = usePagedList(targets, PAGE_SIZE);

	return (
		<Card>
			<CardHeader>
				<div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
					<div className="space-y-1 min-w-0">
						<CardTitle className="flex items-center gap-1.5">
							{m.outreach_targets()}
							<Tooltip>
								<TooltipTrigger render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />} />
								<TooltipContent className="max-w-xs text-sm font-normal">{m.outreach_targets_tooltip()}</TooltipContent>
							</Tooltip>
						</CardTitle>
						<CardDescription>{m.outreach_targets_description()}</CardDescription>
					</div>
					<MinimumCitationsSelect value={minCitations} onChange={onMinCitationsChange} />
				</div>
			</CardHeader>
			<Separator />
			<CardContent>
				{totalItems > 0 ? (
					<>
						<ul className="divide-y divide-border/50">
							{pageItems.map((target) => (
								<TargetRow key={target.domain} target={target} onDomainSelect={onDomainSelect} />
							))}
						</ul>
						<ListPagination page={page} pageSize={PAGE_SIZE} totalItems={totalItems} onPageChange={setPage} />
					</>
				) : (
					<p className="text-sm text-muted-foreground text-center py-4">{m.no_sites_reach_minimum()}</p>
				)}
				<div className="mt-3 space-y-0.5 text-xs text-muted-foreground">
					{belowMinimum > 0 && (
						<p>
							{m.count_sites_below_minimum({
								count: belowMinimum,
								formatted: belowMinimum.toLocaleString(getLocale()),
							})}
						</p>
					)}
					{competitorOwned.domains > 0 && (
						<p>
							{m.competitor_owned_sites_left_out({
								count: competitorOwned.domains,
								formatted: competitorOwned.domains.toLocaleString(getLocale()),
								citations: competitorOwned.citations.toLocaleString(getLocale()),
							})}
						</p>
					)}
				</div>
			</CardContent>
		</Card>
	);
}

function MinimumCitationsSelect({ value, onChange }: { value: number; onChange: (value: number) => void }) {
	const id = useId();
	return (
		<div className="flex shrink-0 items-center gap-2">
			<Label htmlFor={id} className="text-xs font-normal text-muted-foreground">
				{m.minimum_citations()}
			</Label>
			<Select value={value} onValueChange={(next) => onChange(next as number)}>
				<SelectTrigger id={id} size="sm">
					<SelectValue />
				</SelectTrigger>
				<SelectContent align="end">
					{MINIMUM_CITATIONS_OPTIONS.map((option) => (
						<SelectItem key={option} value={option}>
							{option}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	);
}

function TargetRow({
	target,
	onDomainSelect,
}: {
	target: OutreachTargetItem;
	onDomainSelect?: (domain: string) => void;
}) {
	const names = new Intl.ListFormat(getLocale()).format(target.competitors);
	return (
		<li className="flex items-start gap-3 py-2.5">
			<SiteIcon domain={target.domain} size="md" className="mt-0.5" />
			<div className="min-w-0 flex-1">
				<div className="flex items-center gap-2">
					{onDomainSelect ? (
						<Tooltip>
							<TooltipTrigger
								render={
									<button
										type="button"
										className="min-w-0 cursor-pointer truncate text-left text-sm font-medium hover:underline"
										onClick={() => onDomainSelect(target.domain)}
									/>
								}
							>
								{target.domain}
							</TooltipTrigger>
							<TooltipContent className="max-w-xs text-xs font-normal">{m.see_which_of_its()}</TooltipContent>
						</Tooltip>
					) : (
						<span className="min-w-0 truncate text-sm font-medium">{target.domain}</span>
					)}
					<Badge
						className={`shrink-0 text-[10px] px-1.5 py-0 h-[18px] border-0 shadow-none ${getCategoryColorClass(target.category)}`}
					>
						{getCategoryLabel(target.category)}
					</Badge>
				</div>
				<p className="mt-0.5 text-xs text-muted-foreground">{m.answers_mention_names({ names })}</p>
			</div>
			<div className="shrink-0 text-right text-xs text-muted-foreground tabular-nums">
				<p>
					<RichMessage
						message={m.citations_count}
						inputs={{ count: target.citations, formatted: target.citations.toLocaleString(getLocale()) }}
						tags={{ count: (children) => <span className="text-sm font-semibold text-foreground">{children}</span> }}
					/>
				</p>
				<p className="mt-0.5">
					{m.count_prompts({ count: target.promptCount })} · {m.count_models({ count: target.modelCount })}
				</p>
			</div>
		</li>
	);
}
