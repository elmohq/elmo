export interface VisibilityCounts {
	totalRuns: number;
	brandMentionedRuns: number;
	competitorRuns: number;
	weightedMentions: number;
}

export function visibilityMetrics(counts: VisibilityCounts) {
	const { totalRuns } = counts;
	const ratio = (count: number) => (totalRuns > 0 ? count / totalRuns : 0);
	const brandMentionPct = Math.round(ratio(counts.brandMentionedRuns) * 100);
	const competitorMentionPct = Math.round(ratio(counts.competitorRuns) * 100);
	return {
		brandMentionPct,
		competitorMentionPct,
		averageWeightedMentions: ratio(counts.weightedMentions),
		hasVisibilityData: totalRuns > 0 && (brandMentionPct > 0 || competitorMentionPct > 0),
	};
}

interface RankablePrompt {
	value: string;
	totalRuns: number;
	hasVisibilityData: boolean;
	averageWeightedMentions: number;
}

export function byVisibilityThenName(a: RankablePrompt, b: RankablePrompt): number {
	const rank = (prompt: RankablePrompt) => (prompt.hasVisibilityData ? 1 : prompt.totalRuns === 0 ? 2 : 3);
	const rankA = rank(a);
	if (rankA !== rank(b)) return rankA - rank(b);
	if (rankA === 1 && a.averageWeightedMentions !== b.averageWeightedMentions) {
		return b.averageWeightedMentions - a.averageWeightedMentions;
	}
	return a.value.localeCompare(b.value);
}

interface GroupablePrompt extends VisibilityCounts {
	id: string;
	value: string;
	groupId: string;
	createdAt: Date | string;
	citations: number;
	firstEvaluatedAt: Date | string | null;
}

function leadFirst(a: GroupablePrompt, b: GroupablePrompt): number {
	return (
		Number(b.id === b.groupId) - Number(a.id === a.groupId) ||
		new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() ||
		a.id.localeCompare(b.id)
	);
}

/**
 * Folds each variant group into one entry that reads as its parent (or, when
 * the parent isn't among `prompts`, its oldest variant) and sums the group's runs.
 */
export function foldVariantGroups<T extends GroupablePrompt>(prompts: readonly T[]) {
	const groups = new Map<string, T[]>();
	for (const prompt of prompts) {
		const group = groups.get(prompt.groupId);
		if (group) group.push(prompt);
		else groups.set(prompt.groupId, [prompt]);
	}

	return [...groups.values()]
		.map((group) => {
			const [lead] = [...group].sort(leadFirst);
			const sum = (count: (prompt: T) => number) => group.reduce((total, prompt) => total + count(prompt), 0);
			const counts = {
				totalRuns: sum((prompt) => prompt.totalRuns),
				brandMentionedRuns: sum((prompt) => prompt.brandMentionedRuns),
				competitorRuns: sum((prompt) => prompt.competitorRuns),
				weightedMentions: sum((prompt) => prompt.weightedMentions),
			};
			const evaluated = group
				.flatMap((prompt) => (prompt.firstEvaluatedAt ? [new Date(prompt.firstEvaluatedAt)] : []))
				.sort((a, b) => a.getTime() - b.getTime());
			return {
				...lead,
				...counts,
				...visibilityMetrics(counts),
				citations: sum((prompt) => prompt.citations),
				firstEvaluatedAt: evaluated.length > 0 ? evaluated[0] : null,
				memberIds: group.map((prompt) => prompt.id),
			};
		})
		.sort(byVisibilityThenName);
}
