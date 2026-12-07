import { z } from "zod";

export interface Market {
	country: string;
	language: string;
}

export const DEFAULT_MARKET: Market = { country: "US", language: "en" };

interface Country {
	code: string;
	name: string;
	numeric: number;
}

export const COUNTRIES: readonly Country[] = [
	{ code: "US", name: "United States", numeric: 840 },
	{ code: "GB", name: "United Kingdom", numeric: 826 },
	{ code: "CA", name: "Canada", numeric: 124 },
	{ code: "AU", name: "Australia", numeric: 36 },
	{ code: "NZ", name: "New Zealand", numeric: 554 },
	{ code: "IE", name: "Ireland", numeric: 372 },
	{ code: "DE", name: "Germany", numeric: 276 },
	{ code: "AT", name: "Austria", numeric: 40 },
	{ code: "CH", name: "Switzerland", numeric: 756 },
	{ code: "FR", name: "France", numeric: 250 },
	{ code: "BE", name: "Belgium", numeric: 56 },
	{ code: "NL", name: "Netherlands", numeric: 528 },
	{ code: "LU", name: "Luxembourg", numeric: 442 },
	{ code: "ES", name: "Spain", numeric: 724 },
	{ code: "PT", name: "Portugal", numeric: 620 },
	{ code: "IT", name: "Italy", numeric: 380 },
	{ code: "GR", name: "Greece", numeric: 300 },
	{ code: "CY", name: "Cyprus", numeric: 196 },
	{ code: "MT", name: "Malta", numeric: 470 },
	{ code: "SE", name: "Sweden", numeric: 752 },
	{ code: "NO", name: "Norway", numeric: 578 },
	{ code: "DK", name: "Denmark", numeric: 208 },
	{ code: "FI", name: "Finland", numeric: 246 },
	{ code: "PL", name: "Poland", numeric: 616 },
	{ code: "CZ", name: "Czech Republic", numeric: 203 },
	{ code: "SK", name: "Slovakia", numeric: 703 },
	{ code: "HU", name: "Hungary", numeric: 348 },
	{ code: "RO", name: "Romania", numeric: 642 },
	{ code: "BG", name: "Bulgaria", numeric: 100 },
	{ code: "HR", name: "Croatia", numeric: 191 },
	{ code: "RS", name: "Serbia", numeric: 688 },
	{ code: "LT", name: "Lithuania", numeric: 440 },
	{ code: "UA", name: "Ukraine", numeric: 804 },
	{ code: "TR", name: "Turkey", numeric: 792 },
	{ code: "IL", name: "Israel", numeric: 376 },
	{ code: "AE", name: "United Arab Emirates", numeric: 784 },
	{ code: "SA", name: "Saudi Arabia", numeric: 682 },
	{ code: "QA", name: "Qatar", numeric: 634 },
	{ code: "KW", name: "Kuwait", numeric: 414 },
	{ code: "EG", name: "Egypt", numeric: 818 },
	{ code: "MA", name: "Morocco", numeric: 504 },
	{ code: "ZA", name: "South Africa", numeric: 710 },
	{ code: "NG", name: "Nigeria", numeric: 566 },
	{ code: "KE", name: "Kenya", numeric: 404 },
	{ code: "IN", name: "India", numeric: 356 },
	{ code: "SG", name: "Singapore", numeric: 702 },
	{ code: "MY", name: "Malaysia", numeric: 458 },
	{ code: "ID", name: "Indonesia", numeric: 360 },
	{ code: "PH", name: "Philippines", numeric: 608 },
	{ code: "TH", name: "Thailand", numeric: 764 },
	{ code: "VN", name: "Vietnam", numeric: 704 },
	{ code: "JP", name: "Japan", numeric: 392 },
	{ code: "KR", name: "South Korea", numeric: 410 },
	{ code: "TW", name: "Taiwan", numeric: 158 },
	{ code: "HK", name: "Hong Kong", numeric: 344 },
	{ code: "MX", name: "Mexico", numeric: 484 },
	{ code: "BR", name: "Brazil", numeric: 76 },
	{ code: "AR", name: "Argentina", numeric: 32 },
	{ code: "CL", name: "Chile", numeric: 152 },
	{ code: "CO", name: "Colombia", numeric: 170 },
	{ code: "PE", name: "Peru", numeric: 604 },
];

export const LANGUAGES: readonly { code: string; name: string }[] = [
	{ code: "en", name: "English" },
	{ code: "es", name: "Spanish" },
	{ code: "fr", name: "French" },
	{ code: "de", name: "German" },
	{ code: "it", name: "Italian" },
	{ code: "nl", name: "Dutch" },
	{ code: "pt", name: "Portuguese" },
	{ code: "sv", name: "Swedish" },
	{ code: "da", name: "Danish" },
	{ code: "no", name: "Norwegian" },
	{ code: "fi", name: "Finnish" },
	{ code: "pl", name: "Polish" },
	{ code: "cs", name: "Czech" },
	{ code: "sk", name: "Slovak" },
	{ code: "hu", name: "Hungarian" },
	{ code: "ro", name: "Romanian" },
	{ code: "bg", name: "Bulgarian" },
	{ code: "hr", name: "Croatian" },
	{ code: "sr", name: "Serbian" },
	{ code: "lt", name: "Lithuanian" },
	{ code: "el", name: "Greek" },
	{ code: "tr", name: "Turkish" },
	{ code: "uk", name: "Ukrainian" },
	{ code: "ar", name: "Arabic" },
	{ code: "he", name: "Hebrew" },
	{ code: "hi", name: "Hindi" },
	{ code: "id", name: "Indonesian" },
	{ code: "ms", name: "Malay" },
	{ code: "th", name: "Thai" },
	{ code: "vi", name: "Vietnamese" },
	{ code: "ja", name: "Japanese" },
	{ code: "ko", name: "Korean" },
	{ code: "zh", name: "Chinese" },
];

const COUNTRY_BY_CODE = new Map(COUNTRIES.map((country) => [country.code, country]));
const LANGUAGE_BY_CODE = new Map(LANGUAGES.map((language) => [language.code, language]));

export function normalizeCountry(raw: string): string | null {
	const code = raw.trim().toUpperCase();
	return COUNTRY_BY_CODE.has(code) ? code : null;
}

export function normalizeLanguage(raw: string): string | null {
	const code = raw.trim().toLowerCase();
	return LANGUAGE_BY_CODE.has(code) ? code : null;
}

export function countryName(code: string): string {
	return COUNTRY_BY_CODE.get(code)?.name ?? code;
}

export function languageName(code: string): string {
	return LANGUAGE_BY_CODE.get(code)?.name ?? code;
}

/** Google Ads geotarget id for a country: 2000 plus its ISO numeric code (United States 840 → 2840). */
export function googleGeotargetId(country: string): number {
	const entry = COUNTRY_BY_CODE.get(country);
	if (!entry) throw new Error(`Unsupported country "${country}"`);
	return 2000 + entry.numeric;
}

const TRADITIONAL_CHINESE_COUNTRIES = new Set(["TW", "HK"]);

/**
 * The interface language code Google takes as `hl`. Google still writes Hebrew
 * as `iw`, and splits Portuguese and Chinese by region.
 */
export function googleLanguageCode(market: Market): string {
	switch (market.language) {
		case "he":
			return "iw";
		case "pt":
			return market.country === "BR" ? "pt-BR" : "pt-PT";
		case "zh":
			return TRADITIONAL_CHINESE_COUNTRIES.has(market.country) ? "zh-TW" : "zh-CN";
		default:
			return market.language;
	}
}

export function describeLanguageForMarket(market: Market): string {
	if (market.language === "zh") {
		return TRADITIONAL_CHINESE_COUNTRIES.has(market.country) ? "Traditional Chinese" : "Simplified Chinese";
	}
	if (market.language === "pt") return market.country === "BR" ? "Brazilian Portuguese" : "European Portuguese";
	return languageName(market.language);
}

export function marketId(market: Market): string {
	return `${market.language}-${market.country}`;
}

function parseCodes(raw: string | null | undefined, normalize: (code: string) => string | null): string[] {
	if (!raw) return [];
	const codes = raw.split(",").map(normalize);
	return [...new Set(codes.filter((code): code is string => code !== null))];
}

export function parseCountryFilter(raw: string | null | undefined): string[] {
	return parseCodes(raw, normalizeCountry);
}

export function parseLanguageFilter(raw: string | null | undefined): string[] {
	return parseCodes(raw, normalizeLanguage);
}

function codeFilterSchema(normalize: (code: string) => string | null, describe: (code: string) => string) {
	return z.string().superRefine((raw, ctx) => {
		const unknown = raw
			.split(",")
			.map((part) => part.trim())
			.find((part) => part && !normalize(part));
		if (unknown !== undefined) ctx.addIssue({ code: "custom", message: describe(unknown) });
	});
}

export const countryFilterSchema = codeFilterSchema(
	normalizeCountry,
	(code) => `Unsupported country "${code}". Use supported ISO 3166-1 alpha-2 codes such as "GB".`,
);

export const languageFilterSchema = codeFilterSchema(
	normalizeLanguage,
	(code) => `Unsupported language "${code}". Use supported ISO 639-1 codes such as "de".`,
);

export function sameMarket(a: Market, b: Market): boolean {
	return a.country === b.country && a.language === b.language;
}

export function marketName(market: Market): string {
	return `${countryName(market.country)} · ${languageName(market.language)}`;
}

export function resolveMarket(
	prompt: { country: string | null; language: string | null },
	brand: { country: string; language: string },
): Market {
	return { country: prompt.country ?? brand.country, language: prompt.language ?? brand.language };
}

export const countrySchema = z.string().transform((raw, ctx) => {
	const code = normalizeCountry(raw);
	if (code) return code;
	ctx.addIssue({
		code: "custom",
		message: `Unsupported country "${raw}". Use a supported ISO 3166-1 alpha-2 code such as "GB".`,
	});
	return z.NEVER;
});

export const languageSchema = z.string().transform((raw, ctx) => {
	const code = normalizeLanguage(raw);
	if (code) return code;
	ctx.addIssue({
		code: "custom",
		message: `Unsupported language "${raw}". Use a supported ISO 639-1 code such as "de".`,
	});
	return z.NEVER;
});
