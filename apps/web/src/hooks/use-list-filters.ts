import { useNavigate, useSearch } from "@tanstack/react-router";
import { parseCountryFilter, parseLanguageFilter } from "@workspace/config/markets";
import { ALL_MODELS_VALUE } from "@workspace/config/model-filter";
import { useCallback, useMemo } from "react";
import { DEFAULT_LOOKBACK, formatCustomLookback, type LookbackPeriod, lookbackSchema } from "@/lib/lookback";
import { BRAND_ROUTE_ID } from "@/lib/route-subject";

/** The shared dashboard filter params. Validated once at the `$brand` layout
 *  route (`validateSearch: validateBrandFilterSearch`) so every child route
 *  inherits them and links/filtered views stay shareable. `tags` remains a
 *  comma-joined string so existing shared links continue to resolve;
 *  consumers split/join via `splitTags`/`joinTags`. */
export type BrandFilterSearch = {
	model?: string;
	lookback?: string;
	tags?: string;
	countries?: string;
	languages?: string;
	q?: string;
};

// The router's default search parser JSON-parses each value, so `?q=123`
// arrives as a number and a stale `?tags=["a","b"]` link as an array.
// Normalize everything back to plain strings; absent/empty means "no filter".
function asString(value: unknown): string | undefined {
	if (typeof value === "string") return value || undefined;
	if (typeof value === "number" || typeof value === "boolean") return String(value);
	return undefined;
}

export function validateBrandFilterSearch(search: Record<string, unknown>): BrandFilterSearch {
	return {
		model: asString(search.model),
		lookback: asString(search.lookback),
		tags: Array.isArray(search.tags) ? search.tags.map(String).join(",") : asString(search.tags),
		countries: asString(search.countries),
		languages: asString(search.languages),
		q: asString(search.q),
	};
}

export function splitTags(tags: string | undefined): string[] {
	return tags ? tags.split(",").filter(Boolean) : [];
}

export function joinTags(tags: readonly string[]): string | undefined {
	return tags.length > 0 ? tags.join(",") : undefined;
}

/** Lookback is absent because it never narrows a page to zero on its own. */
export const CLEARED_FILTERS = {
	q: undefined,
	tags: undefined,
	countries: undefined,
	languages: undefined,
	model: undefined,
} satisfies Partial<BrandFilterSearch>;

export function hasActiveFilters(filters: BrandFilterSearch): boolean {
	return (
		Boolean(filters.q) ||
		splitTags(filters.tags).length > 0 ||
		parseCountryFilter(filters.countries).length > 0 ||
		parseLanguageFilter(filters.languages).length > 0 ||
		(filters.model ?? ALL_MODELS_VALUE) !== ALL_MODELS_VALUE
	);
}

export function coerceLookback(raw: string | null | undefined, fallback: LookbackPeriod): LookbackPeriod {
	const parsed = lookbackSchema.safeParse(raw);
	return parsed.success ? parsed.data : fallback;
}

/** Write side of the filter URL state: one router navigation per interaction
 *  (`replace`, no scroll reset, so filter clicks never grow history or jump
 *  the page). Setting a key to `undefined` removes it from the URL — pass
 *  that for a filter's default value so default state keeps a clean URL. */
export function useFilterNavigate() {
	const navigate = useNavigate();
	return useCallback(
		(updates: Partial<BrandFilterSearch>) =>
			navigate({
				to: ".",
				search: (prev: Record<string, unknown>) => ({ ...prev, ...updates }),
				replace: true,
				resetScroll: false,
			}),
		[navigate],
	);
}

/** Narrows the date filter to a span of days picked out on a chart. */
export function useZoomToDateRange() {
	const navigate = useFilterNavigate();
	return useCallback(
		(range: { start: string; end: string }) =>
			navigate({ lookback: formatCustomLookback({ from: range.start, to: range.end }) }),
		[navigate],
	);
}

/** URL-persisted state for the standard dashboard filter set (search, tags,
 *  model, lookback). Page-specific keys (e.g. the fan-out `tab`) live in
 *  their own route's `validateSearch` instead.
 *
 *  This subscribes to the whole search object — use it in the component that
 *  composes the page's data query. Display widgets (the filter-bar dropdowns)
 *  keep their own per-key `useSearch` selectors so a lookback click doesn't
 *  re-render the whole bar. */
export function useListFilters() {
	const urlFilters: BrandFilterSearch = useSearch({ from: BRAND_ROUTE_ID });
	const setFilters = useFilterNavigate();

	const model = urlFilters.model ?? ALL_MODELS_VALUE;
	const tags = useMemo(() => splitTags(urlFilters.tags), [urlFilters.tags]);
	const countries = useMemo(() => parseCountryFilter(urlFilters.countries), [urlFilters.countries]);
	const languages = useMemo(() => parseLanguageFilter(urlFilters.languages), [urlFilters.languages]);
	const search = urlFilters.q ?? "";

	return {
		model,
		lookback: coerceLookback(urlFilters.lookback, DEFAULT_LOOKBACK),
		tags,
		countries,
		languages,
		search,
		/** Gates which empty state a page shows: "no data" vs "no matches for
		 *  your filters". */
		isFiltered: hasActiveFilters(urlFilters),
		clearFilters: () => setFilters(CLEARED_FILTERS),
	};
}

/** The shell only reads this subset of `useListFilters()`'s return. */
export interface ListFilterState {
	isFiltered: boolean;
	clearFilters: () => void;
}
