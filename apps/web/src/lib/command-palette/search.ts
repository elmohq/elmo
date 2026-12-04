export interface Searchable {
	label: string;
	keywords?: string[];
}

export interface IndexedItem<T> {
	item: T;
	label: string;
	words: string[];
	initials: string;
	keywords: string;
}

export interface SearchHit<T> {
	item: T;
	score: number;
}

const WORD_BREAK = /[^\p{L}\p{N}]+/u;

/** Sentences match initials and dropped letters too easily, so only short labels are matched loosely. */
const LOOSE_MATCH_MAX_LABEL = 32;

function normalize(text: string): string {
	return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

export function indexItems<T extends Searchable>(items: readonly T[]): IndexedItem<T>[] {
	return items.map((item) => {
		const label = normalize(item.label);
		const words = label.split(WORD_BREAK).filter(Boolean);
		return {
			item,
			label,
			words,
			initials: words.map((word) => word[0]).join(""),
			keywords: normalize((item.keywords ?? []).join(" ")),
		};
	});
}

function isSubsequence(needle: string, haystack: string): boolean {
	let matched = 0;
	for (let i = 0; i < haystack.length && matched < needle.length; i++) {
		if (haystack[i] === needle[matched]) matched++;
	}
	return matched === needle.length;
}

function scoreToken(entry: IndexedItem<unknown>, token: string): number {
	if (entry.label.startsWith(token)) return 100;
	if (entry.words.some((word) => word.startsWith(token))) return 80;
	const loose = entry.label.length <= LOOSE_MATCH_MAX_LABEL;
	if (loose && token.length > 1 && entry.initials.startsWith(token)) return 70;
	if (entry.label.includes(token)) return 60;
	if (entry.keywords.includes(token)) return 40;
	if (loose && token.length > 3 && entry.words.some((word) => word[0] === token[0] && isSubsequence(token, word))) {
		return 20;
	}
	return 0;
}

/**
 * Every word of the query has to land somewhere in the item. Ties keep the
 * order the items were given in, so callers rank by listing the likeliest first.
 */
export function searchItems<T>(index: readonly IndexedItem<T>[], query: string, limit: number): SearchHit<T>[] {
	const normalized = normalize(query).trim();
	const tokens = normalized.split(/\s+/).filter(Boolean);
	if (tokens.length === 0) return [];

	const hits: SearchHit<T>[] = [];
	for (const entry of index) {
		let score = 0;
		let matched = true;
		for (const token of tokens) {
			const tokenScore = scoreToken(entry, token);
			if (tokenScore === 0) {
				matched = false;
				break;
			}
			score += tokenScore;
		}
		if (!matched) continue;
		if (tokens.length > 1 && entry.label.includes(normalized)) score += 50;
		hits.push({ item: entry.item, score: score / tokens.length });
	}

	return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
