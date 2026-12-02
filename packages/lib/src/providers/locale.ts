/** The market every scraped answer is fetched for, set once per instance. */
export interface ScrapeLocale {
	/** ISO 3166-1 alpha-2, upper case. */
	country: string;
	/** ISO 639-1, lower case. */
	language: string;
}

const DEFAULT_LOCALE: ScrapeLocale = { country: "US", language: "en" };

// DataForSEO's country-level location codes are 2000 plus the ISO 3166-1 numeric code.
const ISO_NUMERIC: Record<string, number> = {
	AT: 40,
	AU: 36,
	BE: 56,
	CA: 124,
	CH: 756,
	DE: 276,
	DK: 208,
	ES: 724,
	FR: 250,
	GB: 826,
	IE: 372,
	IT: 380,
	LI: 438,
	LU: 442,
	NL: 528,
	NO: 578,
	PL: 616,
	PT: 620,
	SE: 752,
	US: 840,
};

export function scrapeLocale(env: Record<string, string | undefined> = process.env): ScrapeLocale {
	const country = env.SCRAPE_COUNTRY?.trim().toUpperCase() || DEFAULT_LOCALE.country;
	const language = env.SCRAPE_LANGUAGE?.trim().toLowerCase() || DEFAULT_LOCALE.language;
	if (!(country in ISO_NUMERIC)) {
		throw new Error(`SCRAPE_COUNTRY "${country}" is not supported. Use one of: ${Object.keys(ISO_NUMERIC).join(", ")}`);
	}
	if (!/^[a-z]{2}$/.test(language)) {
		throw new Error(`SCRAPE_LANGUAGE "${language}" must be a two-letter ISO 639-1 code, such as "de"`);
	}
	return { country, language };
}

export function dataforseoLocationCode(country: string): number {
	return 2000 + ISO_NUMERIC[country];
}
