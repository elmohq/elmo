/**
 * Shared utility functions.
 */
import { getModelMeta } from "@workspace/config/models";

/**
 * Display name for a model id. Thin wrapper over `getModelMeta` so the UI
 * works for any deployment-configured model, not just the ones we happen
 * to have hardcoded in a switch. Unknown ids get a title-cased fallback.
 */
export function getModelDisplayName(model: string): string {
	return getModelMeta(model).label;
}

export function formatPercent(part: number, whole: number): string {
	return `${Math.round((part / whole) * 100)}%`;
}

export function groupBy<T>(rows: readonly T[], keyOf: (row: T) => string): Map<string, T[]> {
	const groups = new Map<string, T[]>();
	for (const row of rows) {
		const key = keyOf(row);
		const group = groups.get(key);
		if (group) group.push(row);
		else groups.set(key, [row]);
	}
	return groups;
}
