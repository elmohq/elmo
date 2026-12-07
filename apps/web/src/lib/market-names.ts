import { countryName as englishCountryName, languageName as englishLanguageName } from "@workspace/config/markets";
import { baseLocale, getLocale } from "@/paraglide/runtime.js";

// The English names are curated (e.g. "Turkey", "Hong Kong") and differ from what Intl
// returns for a few codes, so English keeps them and other locales get Intl's names.
function displayName(type: "region" | "language", code: string, english: (code: string) => string): string {
	const locale = getLocale();
	if (locale === baseLocale) return english(code);
	return new Intl.DisplayNames([locale], { type }).of(code) ?? english(code);
}

export const countryName = (code: string) => displayName("region", code, englishCountryName);

export const languageName = (code: string) => displayName("language", code, englishLanguageName);

export function sortedByName<T extends { code: string }>(entries: readonly T[], name: (code: string) => string): T[] {
	const locale = getLocale();
	return [...entries].sort((a, b) => name(a.code).localeCompare(name(b.code), locale));
}
