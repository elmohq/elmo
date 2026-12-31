/**
 * Oldest first, so a new prompt never displaces an old one after a downgrade. A
 * prompt asking for two premium models with one slot left keeps the first rather
 * than stranding a slot the org pays for.
 */
export function computePoolPositions(
	prompts: { id: string; createdAt: Date; premiumModels: string[] }[],
	limits: { maxPrompts: number | null; premiumPool: number },
): { withinPromptPool: Set<string>; premiumByPrompt: Map<string, string[]> } {
	const ordered = [...prompts].sort(
		(a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id),
	);

	const withinPromptPool = new Set<string>();
	for (const prompt of limits.maxPrompts === null ? ordered : ordered.slice(0, limits.maxPrompts)) {
		withinPromptPool.add(prompt.id);
	}

	const premiumByPrompt = new Map<string, string[]>();
	let slotsUsed = 0;
	for (const prompt of ordered) {
		if (!withinPromptPool.has(prompt.id)) continue;
		const admitted: string[] = [];
		for (const model of prompt.premiumModels) {
			if (slotsUsed >= limits.premiumPool) break;
			admitted.push(model);
			slotsUsed++;
		}
		if (admitted.length > 0) premiumByPrompt.set(prompt.id, admitted);
	}

	return { withinPromptPool, premiumByPrompt };
}
