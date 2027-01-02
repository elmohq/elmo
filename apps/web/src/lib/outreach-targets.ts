import { inDomainSet } from "@workspace/lib/citations/domain-categories";
import type { ChannelRows } from "@/lib/citation-channels";

export const MINIMUM_CITATIONS_OPTIONS = [1, 2, 3, 5, 10];
export const DEFAULT_MINIMUM_CITATIONS = 2;

export interface OutreachTarget {
	domain: string;
	/** Every citation of the domain, as Top Cited Domains counts them. */
	citations: number;
	/** The tracked competitors its answers mention, most often first. */
	competitors: string[];
}

export interface OutreachTargets<T extends OutreachTarget = OutreachTarget> {
	targets: T[];
	belowMinimum: number;
	competitorOwned: { domains: number; citations: number };
}

/** A domain has one row per page category, and a brand mention on any of them rules out the whole domain. */
function totalsByDomain(rows: ChannelRows["domains"]) {
	const totals = new Map<string, { citations: number; brandCitations: number }>();
	for (const row of rows) {
		const total = totals.get(row.domain) ?? { citations: 0, brandCitations: 0 };
		total.citations += row.count;
		total.brandCitations += row.brand_count;
		totals.set(row.domain, total);
	}
	return totals;
}

function mentionsByDomain(rows: ChannelRows["competitors"], tracked: Set<string>) {
	const mentions = new Map<string, Map<string, number>>();
	for (const row of rows) {
		if (row.count <= 0 || !tracked.has(row.competitor_name)) continue;
		const byName = mentions.get(row.domain) ?? new Map<string, number>();
		byName.set(row.competitor_name, (byName.get(row.competitor_name) ?? 0) + row.count);
		mentions.set(row.domain, byName);
	}
	return mentions;
}

/** Domains cited in answers that mention a tracked competitor, and in none that mention the brand. */
export function findOutreachTargets(args: {
	rows: ChannelRows;
	brandDomains: Set<string>;
	competitorDomains: Set<string>;
	competitorNames: string[];
	minCitations: number;
}): OutreachTargets {
	const totals = totalsByDomain(args.rows.domains);
	const mentions = mentionsByDomain(args.rows.competitors, new Set(args.competitorNames));

	const result: OutreachTargets = { targets: [], belowMinimum: 0, competitorOwned: { domains: 0, citations: 0 } };
	for (const [domain, byName] of mentions) {
		const total = totals.get(domain);
		if (!total || total.brandCitations > 0 || inDomainSet(domain, args.brandDomains)) continue;
		if (inDomainSet(domain, args.competitorDomains)) {
			result.competitorOwned.domains += 1;
			result.competitorOwned.citations += total.citations;
		} else if (total.citations < args.minCitations) {
			result.belowMinimum += 1;
		} else {
			const competitors = [...byName].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name]) => name);
			result.targets.push({ domain, citations: total.citations, competitors });
		}
	}
	result.targets.sort((a, b) => b.citations - a.citations || a.domain.localeCompare(b.domain));
	return result;
}
