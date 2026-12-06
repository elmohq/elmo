import { IconArrowDownRight, IconExternalLink, IconInfoCircle, IconPlus } from "@tabler/icons-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Separator } from "@workspace/ui/components/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import { formatPeriodLabel, formatUrlForDisplay, UnderlineTabs } from "@/components/citations/shared";
import type { CitationData } from "@/components/citations/types";
import { m } from "@/paraglide/messages.js";

type WhatsChanged = NonNullable<CitationData["whatsChanged"]>;

type ChangeType = "new_pages" | "dropped_pages" | "new_domains" | "dropped_domains";

type Change =
	| ({ type: "new_pages" } & WhatsChanged["newUrls"][number])
	| ({ type: "dropped_pages" } & WhatsChanged["droppedUrls"][number])
	| ({ type: "new_domains" } & WhatsChanged["newDomains"][number])
	| ({ type: "dropped_domains" } & WhatsChanged["droppedDomains"][number]);

const CHANGE_TYPE_TABS: { key: ChangeType; label: string }[] = [
	{
		key: "new_pages",
		get label() {
			return m.citations_recent_changes_card_new_pages();
		},
	},
	{
		key: "dropped_pages",
		get label() {
			return m.citations_recent_changes_card_dropped_pages();
		},
	},
	{
		key: "new_domains",
		get label() {
			return m.citations_recent_changes_card_new_domains();
		},
	},
	{
		key: "dropped_domains",
		get label() {
			return m.citations_recent_changes_card_dropped_domains();
		},
	},
];

const NO_CHANGES: Record<ChangeType, () => string> = {
	new_pages: m.citations_recent_changes_card_no_new_pages,
	dropped_pages: m.citations_recent_changes_card_no_dropped_pages,
	new_domains: m.citations_recent_changes_card_no_new_domains,
	dropped_domains: m.citations_recent_changes_card_no_dropped_domains,
};

const CHANGE_ICONS: Record<ChangeType, ReactNode> = {
	new_pages: <IconPlus className="h-3.5 w-3.5 text-green-600" />,
	new_domains: <IconPlus className="h-3.5 w-3.5 text-green-600" />,
	dropped_pages: <IconArrowDownRight className="h-3.5 w-3.5 text-red-600" />,
	dropped_domains: <IconArrowDownRight className="h-3.5 w-3.5 text-red-600" />,
};

const MAX_VISIBLE_CHANGES = 6;

function describeChange(change: Change): { id: string; label: string; url: string; description: ReactNode } {
	switch (change.type) {
		case "new_pages":
			return {
				id: change.url,
				label: formatUrlForDisplay(change.url),
				url: change.url,
				description: m.citations_recent_changes_card_0_citations_across_prompt({
					count: change.count,
					promptCount: change.promptCount,
				}),
			};
		case "dropped_pages":
			return {
				id: change.url,
				label: formatUrlForDisplay(change.url),
				url: change.url,
				description: m.citations_recent_changes_card_citations({
					previousCount: change.previousCount,
					currentCount: change.currentCount,
				}),
			};
		case "new_domains":
			return {
				id: change.domain,
				label: change.domain,
				url: `https://${change.domain}`,
				description: m.citations_recent_changes_card_citation_in_the_current_period({ count: change.count }),
			};
		case "dropped_domains":
			return {
				id: change.domain,
				label: change.domain,
				url: `https://${change.domain}`,
				description: m.citations_recent_changes_card_citation_last_period_none_now({
					previousCount: change.previousCount,
				}),
			};
	}
}

function ChangeRow({ icon, label, url, description }: { icon: ReactNode } & ReturnType<typeof describeChange>) {
	return (
		<a href={url} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2.5 py-2 group">
			<div className="shrink-0 mt-0.5">{icon}</div>
			<div className="min-w-0 flex-1">
				<div className="flex items-center gap-1.5">
					<span className="text-sm font-medium truncate text-foreground group-hover:underline">{label}</span>
					<IconExternalLink className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
				</div>
				<p className="text-xs text-muted-foreground mt-0.5">{description}</p>
			</div>
		</a>
	);
}

export function RecentChangesCard({ whatsChanged, days }: { whatsChanged: WhatsChanged; days: number }) {
	const [changeTypeFilter, setChangeTypeFilter] = useState<ChangeType>("new_pages");

	const visibleChanges = useMemo((): Change[] => {
		const byType: Record<ChangeType, Change[]> = {
			new_pages: whatsChanged.newUrls.map((u) => ({ type: "new_pages", ...u })),
			dropped_pages: whatsChanged.droppedUrls.map((u) => ({ type: "dropped_pages", ...u })),
			new_domains: whatsChanged.newDomains.map((d) => ({ type: "new_domains", ...d })),
			dropped_domains: whatsChanged.droppedDomains.map((d) => ({ type: "dropped_domains", ...d })),
		};
		return byType[changeTypeFilter].slice(0, MAX_VISIBLE_CHANGES);
	}, [whatsChanged, changeTypeFilter]);

	return (
		<Card className="h-full flex flex-col">
			<CardHeader>
				<CardTitle className="flex items-center gap-1.5">
					{m.citations_recent_changes_card_recent_changes()}
					<Tooltip>
						<TooltipTrigger render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />} />
						<TooltipContent className="max-w-xs text-sm font-normal">
							{m.citations_recent_changes_card_compares_this_with_the_before_it({
								days: formatPeriodLabel(days),
								days2: formatPeriodLabel(days),
							})}
						</TooltipContent>
					</Tooltip>
				</CardTitle>
				<CardDescription>
					{m.citations_recent_changes_card_how_ai_citations_have_shifted_over({ days: formatPeriodLabel(days) })}
				</CardDescription>
			</CardHeader>
			<Separator />
			<CardContent className="flex-1">
				<UnderlineTabs
					tabs={CHANGE_TYPE_TABS}
					activeKey={changeTypeFilter}
					onSelect={(key) => setChangeTypeFilter(key)}
				/>
				<div className="divide-y divide-border/50">
					{visibleChanges.map((change) => {
						const described = describeChange(change);
						return <ChangeRow key={`${change.type}-${described.id}`} icon={CHANGE_ICONS[change.type]} {...described} />;
					})}
					{visibleChanges.length === 0 && (
						<p className="text-sm text-muted-foreground text-center py-4">{NO_CHANGES[changeTypeFilter]()}</p>
					)}
				</div>
			</CardContent>
		</Card>
	);
}
