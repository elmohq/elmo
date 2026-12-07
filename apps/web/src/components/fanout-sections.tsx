/**
 * Shared fan-out UI sections, used by the Query Fan-Out page and the prompt
 * details "Web Queries" tab: variation lines with prompt-keyword bolding and
 * run counts, a per-model variations breakdown, and the Query Words section
 * (term cloud + Added/Preserved/Dropped word changes).
 */

import { IconInfoCircle } from "@tabler/icons-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Separator } from "@workspace/ui/components/separator";
import { Switch } from "@workspace/ui/components/switch";
import { Tabs, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { useState } from "react";
import { ProgressBarChart } from "@/components/progress-bar-chart";
import { WordCloud } from "@/components/word-cloud";
import {
	type FanoutQueryStat,
	type ModelFanoutStat,
	normTok,
	type TermStat,
	type WordChangeStat,
	type WordChanges,
} from "@/lib/fanout-analysis";
import { getModelDisplayName } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";

const FANOUT_PURPLE = "#8b5cf6";

export function InfoTip({ children }: { children: React.ReactNode }) {
	return (
		<Tooltip>
			<TooltipTrigger render={<span className="cursor-help" />}>
				<IconInfoCircle className="text-muted-foreground/60 size-3.5" />
			</TooltipTrigger>
			<TooltipContent className="max-w-xs text-sm font-normal">{children}</TooltipContent>
		</Tooltip>
	);
}

/**
 * Engines that ran with web search but contributed no usable queries — they
 * searched with the prompt itself or don't reveal their searches. Purely
 * data-derived (search runs without exposed queries), so it stays correct for
 * any provider/model combination. Renders nothing when every engine exposed
 * queries.
 */
export function UnknownQueriesNote({ byModel }: { byModel: ModelFanoutStat[] }) {
	const hidden = byModel.filter((m) => m.runs > 0 && m.totalQueries === 0);
	if (hidden.length === 0) return null;
	return (
		<div className="text-muted-foreground text-xs">
			{m.fanout_sections_ran_with_web_search_enabled_but({
				engines: hidden.map((m) => getModelDisplayName(m.model)).join(", "),
			})}
		</div>
	);
}

/** Per-model share of one variation's runs, shown inline as "2× ChatGPT". */
export interface VariationModelCount {
	model: string;
	count: number;
}

export function VariationLine({
	variation,
	keywords,
	modelCounts,
}: {
	variation: FanoutQueryStat;
	keywords: Set<string>;
	/** When provided, replaces the plain total with per-model counts. */
	modelCounts?: VariationModelCount[];
}) {
	const seen = new Map<string, number>();
	const segs = variation.query
		.split(/\s+/)
		.filter(Boolean)
		.map((w) => {
			const n = seen.get(w) ?? 0;
			seen.set(w, n + 1);
			return { text: w, bold: keywords.has(normTok(w)), key: `${w}:${n}` };
		});
	return (
		<div className="flex items-baseline justify-between gap-4">
			<div className="min-w-0 text-sm leading-6 break-words">
				{segs.map((s) => (
					<span key={s.key} className={s.bold ? "text-foreground font-semibold" : "text-muted-foreground"}>
						{s.text}{" "}
					</span>
				))}
			</div>
			{modelCounts?.length ? (
				<span
					className="text-muted-foreground shrink-0 text-right text-xs tabular-nums leading-6"
					title={m.fanout_sections_times_each_engine_ran_this_search()}
				>
					{modelCounts
						.map((mc) => `${mc.count.toLocaleString(getLocale())}× ${getModelDisplayName(mc.model)}`)
						.join(" · ")}
				</span>
			) : (
				<span
					className="text-muted-foreground shrink-0 text-sm tabular-nums"
					title={m.fanout_sections_times_engines_ran_this_search()}
				>
					{variation.count.toLocaleString(getLocale())}×
				</span>
			)}
		</div>
	);
}

export function VariationsList({
	variations,
	keywords,
	totalUnique,
	modelCounts,
}: {
	variations: FanoutQueryStat[];
	keywords: Set<string>;
	/** Full distinct count, when `variations` is a capped slice of it. */
	totalUnique?: number;
	/** query → per-model counts, for the inline "2× ChatGPT" breakdown. */
	modelCounts?: Map<string, VariationModelCount[]>;
}) {
	if (variations.length === 0) {
		return (
			<div className="text-muted-foreground py-4 text-sm">{m.fanout_sections_no_web_queries_for_this_selection()}</div>
		);
	}
	return (
		<div className="space-y-2">
			{variations.map((v) => (
				<VariationLine key={v.query} variation={v} keywords={keywords} modelCounts={modelCounts?.get(v.query)} />
			))}
			{totalUnique !== undefined && totalUnique > variations.length && (
				<div className="text-muted-foreground text-xs">
					{m.fanout_sections_top_of_variations_shown({
						length: variations.length,
						totalUnique: totalUnique.toLocaleString(getLocale()),
					})}
				</div>
			)}
		</div>
	);
}

type WordTab = "added" | "preserved" | "dropped";

const WORD_TAB_HELP: Record<WordTab, () => string> = {
	added: m.fanout_sections_words_engines_add_that_werent_in,
	preserved: m.fanout_sections_words_from_your_prompt_engines_keep,
	dropped: m.fanout_sections_words_from_your_prompt_engines_leave,
};

const NO_WORDS: Record<WordTab, { all: () => string; withoutStopWords: () => string }> = {
	added: {
		all: m.fanout_sections_no_added_words_found,
		withoutStopWords: m.fanout_sections_no_added_words_without_stop_words,
	},
	preserved: {
		all: m.fanout_sections_no_preserved_words_found,
		withoutStopWords: m.fanout_sections_no_preserved_words_without_stop_words,
	},
	dropped: {
		all: m.fanout_sections_no_dropped_words_found,
		withoutStopWords: m.fanout_sections_no_dropped_words_without_stop_words,
	},
};

export function QueryWordsSection({ terms, wordChanges }: { terms: TermStat[]; wordChanges: WordChanges }) {
	const [tab, setTab] = useState<WordTab>("added");
	const [hideStop, setHideStop] = useState(true);

	const words: WordChangeStat[] = wordChanges[tab];
	const shown = hideStop ? words.filter((w) => !w.isStop) : words;
	const items = shown.slice(0, 18).map((w) => ({
		label: w.word,
		count: w.count,
		suffix: <span className="text-muted-foreground tabular-nums text-xs">{w.sharePct}%</span>,
	}));

	return (
		<div className="space-y-6">
			<Card className="py-4">
				<CardContent>
					<WordCloud terms={terms} />
				</CardContent>
			</Card>

			<Card className="gap-4">
				<CardHeader>
					<div className="flex flex-wrap items-center justify-between gap-3">
						<div>
							<CardTitle className="flex items-center gap-1.5 text-base">
								{m.fanout_sections_word_changes()}
								<InfoTip>{WORD_TAB_HELP[tab]()}</InfoTip>
							</CardTitle>
							<CardDescription>{m.fanout_sections_how_engines_rewrite_your_prompt_wording()}</CardDescription>
						</div>
						<div className="flex items-center gap-4">
							<div className="flex items-center gap-2">
								<Switch id="qf-hide-stop" checked={hideStop} onCheckedChange={setHideStop} />
								<label htmlFor="qf-hide-stop" className="text-muted-foreground cursor-pointer text-sm">
									{m.fanout_sections_hide_stop_words()}
								</label>
							</div>
							<Tabs value={tab} onValueChange={(v) => setTab(v as WordTab)}>
								<TabsList>
									<TabsTrigger value="added">{m.fanout_sections_added()}</TabsTrigger>
									<TabsTrigger value="preserved">{m.fanout_sections_preserved()}</TabsTrigger>
									<TabsTrigger value="dropped">{m.fanout_sections_dropped()}</TabsTrigger>
								</TabsList>
							</Tabs>
						</div>
					</div>
				</CardHeader>
				<Separator />
				<CardContent>
					{items.length > 0 ? (
						<ProgressBarChart items={items} defaultColor={FANOUT_PURPLE} />
					) : (
						<div className="text-muted-foreground py-6 text-center text-sm">
							{hideStop ? NO_WORDS[tab].withoutStopWords() : NO_WORDS[tab].all()}
						</div>
					)}
				</CardContent>
			</Card>
		</div>
	);
}
