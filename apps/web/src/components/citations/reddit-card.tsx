import { IconChevronDown, IconExternalLink, IconInfoCircle } from "@tabler/icons-react";
import { Badge } from "@workspace/ui/components/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Separator } from "@workspace/ui/components/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { useState } from "react";
import { formatUrlForDisplay } from "@/components/citations/shared";
import { ListPagination, usePagedList } from "@/components/list-pagination";
import type { Subreddit } from "@/lib/subreddits";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";

const SUBREDDITS_PAGE_SIZE = 8;

export function RedditCard({ subreddits }: { subreddits: Subreddit[] }) {
	const [expandedSubreddit, setExpandedSubreddit] = useState<string | null>(null);
	const { page, setPage, pageItems, totalItems } = usePagedList(subreddits, SUBREDDITS_PAGE_SIZE);

	return (
		<Card>
			<CardHeader>
				<CardTitle className="flex items-center gap-1.5">
					{m.common_reddit()}
					<Tooltip>
						<TooltipTrigger render={<IconInfoCircle className="h-3.5 w-3.5 text-muted-foreground cursor-help" />} />
						<TooltipContent className="max-w-xs text-sm font-normal">
							{m.citations_reddit_card_reddit_communities_most_frequently_cited_by()}
						</TooltipContent>
					</Tooltip>
				</CardTitle>
				<CardDescription>{m.citations_reddit_card_top_cited_subreddits_which_reddit_communities()}</CardDescription>
			</CardHeader>
			<Separator />
			<CardContent>
				<div className="divide-y divide-border/50">
					{pageItems.map((sub) => {
						const isExpanded = expandedSubreddit === sub.name;
						return (
							<div key={sub.name}>
								<div className="flex items-center justify-between py-2">
									<button
										type="button"
										onClick={() => setExpandedSubreddit(isExpanded ? null : sub.name)}
										className="flex items-center gap-1.5 min-w-0 cursor-pointer group"
									>
										<IconChevronDown
											className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${isExpanded ? "" : "-rotate-90"}`}
										/>
										<span className="text-sm font-medium text-foreground group-hover:underline truncate">
											{sub.name}
										</span>
										{sub.allNew && (
											<Badge className="text-[10px] px-1.5 py-0 h-[18px] border-0 shadow-none bg-green-100 text-green-700">
												{m.citations_new_badge()}
											</Badge>
										)}
										{!sub.allNew && sub.newPages > 0 && (
											<span className="text-[10px] text-green-600 whitespace-nowrap">
												{m.citations_reddit_card_new({ newPages: sub.newPages })}
											</span>
										)}
										{sub.hasDropped && (
											<span className="text-[10px] text-red-500 whitespace-nowrap">
												{m.citations_reddit_card_some_dropped()}
											</span>
										)}
									</button>
									<div className="flex items-center gap-2 shrink-0 ml-3">
										<span className="text-sm font-semibold tabular-nums">{sub.count.toLocaleString(getLocale())}</span>
										<a
											href={`https://reddit.com/${sub.name}`}
											target="_blank"
											rel="noopener noreferrer"
											onClick={(e) => e.stopPropagation()}
											className="text-muted-foreground hover:text-foreground transition-colors"
										>
											<IconExternalLink className="h-3.5 w-3.5" />
										</a>
									</div>
								</div>
								{isExpanded && sub.urls.length > 0 && (
									<div className="pl-5 pb-2 space-y-0.5">
										{sub.urls.map((u) => (
											<a
												key={u.url}
												href={u.url}
												target="_blank"
												rel="noopener noreferrer"
												className="flex items-center justify-between py-1 group text-xs"
											>
												<span className="text-muted-foreground group-hover:text-foreground group-hover:underline truncate min-w-0 flex items-center gap-1.5">
													{u.title || formatUrlForDisplay(u.url)}
													{u.isNew && (
														<Badge className="text-[9px] px-1 py-0 h-[14px] border-0 shadow-none bg-green-100 text-green-700 shrink-0">
															{m.citations_new_badge()}
														</Badge>
													)}
												</span>
												<span className="tabular-nums text-muted-foreground shrink-0 ml-3">
													{u.count.toLocaleString(getLocale())}
												</span>
											</a>
										))}
									</div>
								)}
							</div>
						);
					})}
				</div>
				<ListPagination page={page} pageSize={SUBREDDITS_PAGE_SIZE} totalItems={totalItems} onPageChange={setPage} />
			</CardContent>
		</Card>
	);
}
