import { type CitationCategory, extractDomain } from "@workspace/lib/citations/domain-categories";
import type { PerPromptCitationDomainRow } from "@/lib/rollup-read";

export interface CompetitorOnlyPrompt {
	id: string;
	value: string;
	competitorCitationCount: number;
	uniqueCompetitors: number;
}

/**
 * Prompts whose answers cite competitors but never the brand — the clearest
 * "you are missing from this conversation" signal the citation data carries.
 */
export function buildCompetitorOnlyPrompts(args: {
	pages: PerPromptCitationDomainRow[];
	competitorsList: { id: string; domains: string[] }[];
	promptValue: (promptId: string) => string | undefined;
	categorizeDomain: (domain: string) => CitationCategory;
}): CompetitorOnlyPrompt[] {
	const competitorByDomain = args.competitorsList
		.flatMap((competitor) => competitor.domains.map((domain) => ({ domain: extractDomain(domain), id: competitor.id })))
		.filter((entry) => entry.domain);

	const competitorFor = (citationDomain: string): string | undefined => {
		const normalized = extractDomain(citationDomain);
		return competitorByDomain.find((entry) => normalized === entry.domain || normalized.endsWith(`.${entry.domain}`))
			?.id;
	};

	const byPrompt = new Map<string, { hasBrand: boolean; hasCompetitor: boolean; count: number; ids: Set<string> }>();
	for (const row of args.pages) {
		const category = args.categorizeDomain(row.domain);
		let entry = byPrompt.get(row.prompt_id);
		if (!entry) {
			entry = { hasBrand: false, hasCompetitor: false, count: 0, ids: new Set() };
			byPrompt.set(row.prompt_id, entry);
		}
		if (category === "brand") entry.hasBrand = true;
		if (category !== "competitor") continue;
		entry.hasCompetitor = true;
		entry.count += Number(row.count);
		const competitorId = competitorFor(row.domain);
		if (competitorId) entry.ids.add(competitorId);
	}

	return [...byPrompt.entries()]
		.filter(([, entry]) => entry.hasCompetitor && !entry.hasBrand)
		.map(([promptId, entry]) => ({
			id: promptId,
			value: args.promptValue(promptId),
			competitorCitationCount: entry.count,
			uniqueCompetitors: entry.ids.size,
		}))
		.filter((prompt): prompt is CompetitorOnlyPrompt => prompt.value !== undefined)
		.sort((a, b) => b.competitorCitationCount - a.competitorCitationCount);
}
